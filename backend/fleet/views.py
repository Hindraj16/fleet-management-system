from rest_framework import viewsets, filters, status
from rest_framework.decorators import action, api_view
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from django.utils.dateparse import parse_datetime   
import xml.etree.ElementTree as ET
from django.utils import timezone
from django.db.models import Q, OuterRef, Subquery
import json
from .models import Vehicle, GPSLocation, Route, RouteHistory, MobileGPSLocation
from .serializers import VehicleSerializer, GPSLocationSerializer, RouteSerializer, RouteHistorySerializer, MobileGPSLocationSerializer


class VehicleViewSet(viewsets.ModelViewSet):
    queryset = Vehicle.objects.all().order_by("-created_at")
    serializer_class = VehicleSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ["vehicle_number", "device_id", "vendor_name"]


class GPSLocationViewSet(viewsets.ModelViewSet):
    serializer_class = GPSLocationSerializer
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ["gps_timestamp", "speed"]
    ordering = ["-gps_timestamp"]


    @action(detail=False, methods=["post"], url_path="receive-gps")
    def receive_gps(request):
        imei = request.data.get("imei")
        latitude = request.data.get("latitude")
        longitude = request.data.get("longitude")
        speed = request.data.get("speed", 0)
        ignition = request.data.get("ignition", False)
        gps_timestamp = request.data.get("gps_timestamp")
        if not imei:
            return Response({"error": "IMEI is required"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            vehicle = Vehicle.objects.get(imei_number=imei)
        except Vehicle.DoesNotExist:
            return Response({"error": "Vehicle not found"},status=status.HTTP_404_NOT_FOUND)
        gps_time = parse_datetime(gps_timestamp)
        location = GPSLocation.objects.create(vehicle=vehicle, latitude=latitude, longitude=longitude, speed=speed, gnition=ignition, gps_timestamp=gps_time)
        return Response({"message": "GPS data saved","vehicle": vehicle.vehicle_number,"location_id": location.id})

    def get_queryset(self):
        queryset = GPSLocation.objects.select_related("vehicle").all()
        vehicle_id = self.request.query_params.get("vehicle") or self.request.query_params.get("vehicle_id")
        device_id = self.request.query_params.get("device_id")
        if vehicle_id:
            queryset = queryset.filter(vehicle_id=vehicle_id)
        elif device_id:
            queryset = queryset.filter(vehicle__device_id=device_id)
        start_time = self.request.query_params.get("start_time")
        end_time = self.request.query_params.get("end_time")
        if start_time:
            parsed_start = parse_datetime(start_time)
            if parsed_start:
                queryset = queryset.filter(gps_timestamp__gte=parsed_start)
        if end_time:
            parsed_end = parse_datetime(end_time)
            if parsed_end:
                queryset = queryset.filter(gps_timestamp__lte=parsed_end)

        return queryset

    @action(detail=False, methods=["get"], url_path="latest")
    def latest_locations(self, request):
        vehicles = Vehicle.objects.filter(is_active=True)
        latest_pings = []

        for vehicle in vehicles:
            latest_ping = (GPSLocation.objects.filter(vehicle=vehicle).order_by("-gps_timestamp").first())
            if latest_ping:
                latest_pings.append(self.get_serializer(latest_ping).data)

        return Response(latest_pings, status=status.HTTP_200_OK)
    
    @action(detail=False, methods=["get"], url_path=r'live-status/(?P<vehicle_identifier>[^/]+)')
    def live_status(self, request, vehicle_identifier=None):
        identifier_str = str(vehicle_identifier).strip()
        vehicle_query = Q(id=int(identifier_str)) | Q(vehicle_number=identifier_str) if identifier_str.isdigit() else Q(vehicle_number=identifier_str)
        vehicle = Vehicle.objects.filter(vehicle_query).first()

        if not vehicle:
            return Response({"detail": f"Vehicle '{vehicle_identifier}' not found."},status=status.HTTP_404_NOT_FOUND)

        latest_ping = (GPSLocation.objects.filter(vehicle=vehicle).order_by("-gps_timestamp").first())

        if not latest_ping:
            return Response({"detail": f"No GPS data found for vehicle '{vehicle_identifier}'."},status=status.HTTP_404_NOT_FOUND)

        serializer = self.get_serializer(latest_ping)
        return Response(serializer.data, status=status.HTTP_200_OK)

def parse_kml_file(uploaded_file):
    uploaded_file.seek(0)
    try:
        tree = ET.parse(uploaded_file)
        root = tree.getroot()
    except Exception as e:
        raise ValueError(f"Invalid KML file: {str(e)}")
    coordinates = []
    for element in root.iter():
        if element.tag.endswith("coordinates"):
            text = element.text or ""
            for coord in text.strip().split():
                parts = coord.split(",")
                if len(parts) >= 2:
                    try:
                        longitude = float(parts[0])
                        latitude = float(parts[1])
                        coordinates.append([latitude, longitude])
                    except ValueError:
                        continue
    return coordinates

class RouteHistoryViewSet(viewsets.ModelViewSet):
    queryset = RouteHistory.objects.all().order_by("-created_at")
    serializer_class = RouteHistorySerializer
    
class RouteViewSet(viewsets.ModelViewSet):
    queryset = Route.objects.all().order_by("-updated_at")
    serializer_class = RouteSerializer

    def create(self, request, *args, **kwargs):
        print("\n========== CREATE / UPLOAD ROUTE ==========")
        print("REQUEST DATA:", request.data)
        print("REQUEST FILES:", request.FILES)  
        print("==========================================")

        route_name = request.data.get("route_name")
        uploaded_file = request.FILES.get("file") or request.FILES.get("kml_file")
        
        if not route_name:
            return Response({"detail": "Route name is required."}, status=status.HTTP_400_BAD_REQUEST)

        coordinates = []
        if uploaded_file:
            try:
                coordinates = parse_kml_file(uploaded_file)
                uploaded_file.seek(0)
            except ValueError as e:
                return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        if not coordinates and "coordinates" in request.data:
            raw_coords = request.data.get("coordinates")
            if isinstance(raw_coords, str):
                try:
                    coordinates = json.loads(raw_coords)
                except json.JSONDecodeError:
                    pass
            elif isinstance(raw_coords, list):
                coordinates = raw_coords

        if not coordinates:
            return Response({"detail": "No valid coordinates found."}, status=status.HTTP_400_BAD_REQUEST)
            
        print("Parsed coordinates sample:", coordinates[:5])
        print("Total coordinate points:", len(coordinates))
        
        # जुना रूट असल्यास तो काढून नवीन सेव्ह करणे (Upload KML File साठी)
        Route.objects.filter(route_name__iexact=route_name).delete()

        route_kwargs = {
            "route_name": route_name,
            "coordinates": coordinates,
        }
        if uploaded_file:
            route_kwargs["file"] = uploaded_file

        route = Route.objects.create(**route_kwargs)

        RouteHistory.objects.create(
            route_name=route_name, 
            file_name=uploaded_file.name if uploaded_file else f"{route_name}.kml", 
            coordinates=coordinates,
        )

        serializer = self.get_serializer(route)
        print("\n========== ROUTE SAVED SUCCESSFULLY ==========")
        print(serializer.data)
        print("==============================================\n")
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'], url_path='save-route')
    def save_route_endpoint(self, request):
        print("\n========== SAVE EDITED ROUTE ENDPOINT ==========")
        print("REQUEST DATA:", request.data)
        print("================================================")

        data = request.data
        route_name = data.get("route_name")
        coordinates = data.get("coordinates")

        if not route_name or not coordinates:
            return Response({"detail": "Route name and coordinates are required."}, status=status.HTTP_400_BAD_REQUEST)

        if isinstance(coordinates, str):
            try:
                coordinates = json.loads(coordinates)
            except json.JSONDecodeError:
                pass

        route, created = Route.objects.update_or_create(
            route_name__iexact=route_name,
            defaults={
                "route_name": route_name,
                "coordinates": coordinates,
            }
        )

        RouteHistory.objects.create(
            route_name=route_name,
            file_name=f"{route_name}_edited.kml",
            coordinates=coordinates
        )

        serializer = self.get_serializer(route)
        return Response({
            "status": "success",
            "message": f"Route '{route_name}' successfully saved!",
            "data": serializer.data
        }, status=status.HTTP_200_OK)

    def get_queryset(self):
        queryset = super().get_queryset()
        route_name = self.request.query_params.get("route_name") or self.request.query_params.get("name")
        if route_name:
            queryset = queryset.filter(route_name__icontains=route_name)
        return queryset

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        
        route_name = request.data.get("route_name", instance.route_name)
        uploaded_file = request.FILES.get("file") or request.FILES.get("kml_file")
        
        coordinates = instance.coordinates 

        if uploaded_file:
            try:
                coordinates = parse_kml_file(uploaded_file)
                uploaded_file.seek(0)
                instance.file = uploaded_file
            except ValueError as e:
                return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
            if not coordinates:
                return Response({"detail": "No valid coordinates found in KML."}, status=status.HTTP_400_BAD_REQUEST)
        elif "coordinates" in request.data:
            raw_coords = request.data.get("coordinates")
            if isinstance(raw_coords, str):
                try:
                    coordinates = json.loads(raw_coords)
                except json.JSONDecodeError:
                    coordinates = raw_coords
            elif isinstance(raw_coords, list):
                coordinates = raw_coords

        instance.route_name = route_name
        instance.coordinates = coordinates
        instance.save()

        RouteHistory.objects.create(
            route_name=route_name,
            file_name=uploaded_file.name if uploaded_file else (instance.file.name if instance.file else f"{route_name}.kml"),
            coordinates=coordinates,
        )

        serializer = self.get_serializer(instance)
        return Response(serializer.data, status=status.HTTP_200_OK)
    
    def partial_update(self, request, *args, **kwargs):
        kwargs["partial"] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        self.perform_destroy(instance)
        return Response({"message": "Saved route successfully deleted."}, status=status.HTTP_204_NO_CONTENT)
    
class AssignedRouteViewSet(viewsets.ModelViewSet):
    queryset = Route.objects.select_related('assign_vehicle').all()
    serializer_class = RouteSerializer

    def create(self, request, *args, **kwargs):
        vehicle_input = request.data.get("vehicle") or request.data.get("assign_vehicle")
        route_input = request.data.get("route") or request.data.get("route_name")
        status_input = request.data.get("status", "active")

        if not vehicle_input or not route_input:
            return Response(
                {"message": "Please select vehicle and route."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 1. Search Vehicle (ID किंवा vehicle_number द्वारे)
        vehicle_str = str(vehicle_input).strip()
        vehicle = Vehicle.objects.filter(
            Q(id=int(vehicle_str)) | Q(vehicle_number__iexact=vehicle_str)
            if vehicle_str.isdigit()
            else Q(vehicle_number__iexact=vehicle_str)
        ).first()

        if not vehicle:
            return Response(
                {"message": f"Vehicle '{vehicle_input}' not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # 2. Search Route in RouteHistory
        route_str = str(route_input).strip()
        route_history = RouteHistory.objects.filter(
            Q(id=int(route_str)) | Q(route_name__iexact=route_str)
            if route_str.isdigit()
            else Q(route_name__iexact=route_str)
        ).first()

        if not route_history:
            return Response(
                {"message": f"Route '{route_input}' not found in Route History."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # 3. हा route आधीच दुसऱ्या कोणत्याही vehicle ला assign आहे का तपासा
        assigned_to_other_vehicle = (
            Route.objects.filter(
                route_name__iexact=route_history.route_name,
                assign_vehicle__isnull=False,
            )
            .exclude(assign_vehicle=vehicle)
            .select_related('assign_vehicle')
            .first()
        )

        if assigned_to_other_vehicle:
            other_veh_name = getattr(
                assigned_to_other_vehicle.assign_vehicle,
                'vehicle_number',
                assigned_to_other_vehicle.assign_vehicle_id,
            )
            return Response(
                {
                    "message": f"Route '{route_history.route_name}' is already assigned to vehicle '{other_veh_name}'."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        final_coordinates = getattr(route_history, 'coordinates', [])
        file_obj = getattr(route_history, 'file', None) or getattr(route_history, 'kml_file', None)

        # 4. आधी या गाडीला assign असलेला route किंवा unassigned record (NA) शोधा
        existing_assignment = Route.objects.filter(
            Q(assign_vehicle=vehicle) | Q(assign_vehicle__isnull=True),
            route_name__iexact=route_history.route_name,
        ).first()

        if existing_assignment:
            existing_assignment.assign_vehicle = vehicle
            existing_assignment.status = status_input
            if not existing_assignment.file and file_obj:
                existing_assignment.file = file_obj
            if not existing_assignment.coordinates and final_coordinates:
                existing_assignment.coordinates = final_coordinates

            existing_assignment.save()
            serializer = self.get_serializer(existing_assignment)
            return Response(
                {"message": "Route Assigned/Updated Successfully.", "data": serializer.data},
                status=status.HTTP_200_OK,
            )

        # 5. जर अजिबातच सापडला नाही तर नवीन assignment तयार करा
        assigned_route = Route.objects.create(
            assign_vehicle=vehicle,
            route_name=route_history.route_name,
            file=file_obj,
            coordinates=final_coordinates,
            status=status_input,
        )
        serializer = self.get_serializer(assigned_route)
        return Response(
            {"message": "Route Assigned Successfully.", "data": serializer.data},
            status=status.HTTP_201_CREATED,
        )

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        status_input = request.data.get("status")

        if "assign_vehicle" in request.data:
            assign_vehicle_input = request.data.get("assign_vehicle")
            if not assign_vehicle_input:
                instance.assign_vehicle = None
                instance.status = 'unassigned'
            else:
                veh_str = str(assign_vehicle_input).strip()
                vehicle = Vehicle.objects.filter(
                    Q(id=int(veh_str)) | Q(vehicle_number__iexact=veh_str)
                    if veh_str.isdigit()
                    else Q(vehicle_number__iexact=veh_str)
                ).first()
                if not vehicle:
                    return Response(
                        {"message": f"Vehicle '{assign_vehicle_input}' not found."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                # दुसऱ्या vehicle ला आधीच हाच route_name assign असेल तर ब्लॉक करा
                conflict = (
                    Route.objects.filter(
                        route_name__iexact=instance.route_name,
                        assign_vehicle__isnull=False,
                    )
                    .exclude(pk=instance.pk)
                    .exclude(assign_vehicle=vehicle)
                    .select_related('assign_vehicle')
                    .first()
                )
                if conflict:
                    other_veh_name = getattr(
                        conflict.assign_vehicle,
                        'vehicle_number',
                        conflict.assign_vehicle_id,
                    )
                    return Response(
                        {
                            "message": f"Route '{instance.route_name}' is already assigned to vehicle '{other_veh_name}'."
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                instance.assign_vehicle = vehicle
        if status_input is not None:
            instance.status = status_input

        instance.save()
        serializer = self.get_serializer(instance)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path=r'by-vehicle/(?P<vehicle_identifier>[^/]+)')
    def get_by_vehicle(self, request, vehicle_identifier=None):
        identifier_str = str(vehicle_identifier).strip()
        query = (
            Q(assign_vehicle__id=int(identifier_str))
            | Q(assign_vehicle__vehicle_number__iexact=identifier_str)
            if identifier_str.isdigit()
            else Q(assign_vehicle__vehicle_number__iexact=identifier_str)
        )
        assignments = Route.objects.filter(query).order_by('-updated_at')
        if not assignments.exists():
            return Response([], status=status.HTTP_200_OK)
        serializer = self.get_serializer(assignments, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK) 
    
class MobileGPSAPIView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        try:
            vehicle_id = request.data.get("vehicle_id")

            latitude = float(request.data.get("latitude"))
            longitude = float(request.data.get("longitude"))

            speed = float(request.data.get("speed") or 0)
            accuracy = request.data.get("accuracy")

            accuracy = (
                float(accuracy) if accuracy is not None else None
            )

            gps_time = parse_datetime(
                request.data.get("gps_timestamp", "")
            )

            if not (-90 <= latitude <= 90):
                raise ValueError("Invalid latitude")

            if not (-180 <= longitude <= 180):
                raise ValueError("Invalid longitude")

            if speed < 0 or (accuracy is not None and accuracy < 0):
                raise ValueError("Invalid GPS measurements")

            if gps_time is None:
                raise ValueError("Invalid GPS timestamp")

            if timezone.is_naive(gps_time):
                gps_time = timezone.make_aware(gps_time)

            vehicle = Vehicle.objects.get(id=vehicle_id)

            location = GPSLocation.objects.create(
                vehicle=vehicle,
                latitude=latitude,
                longitude=longitude,
                speed=speed,
                accuracy=accuracy,
                gps_timestamp=gps_time
            )

            return Response({
                "message": "GPS location saved successfully",
                "vehicle_id": vehicle.id,
                "latitude": str(location.latitude),
                "longitude": str(location.longitude),
                "speed": location.speed,
                "accuracy": location.accuracy,
                "gps_timestamp": location.gps_timestamp
            }, status=status.HTTP_201_CREATED)

        except Vehicle.DoesNotExist:
            return Response(
                {"error": "Vehicle not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        except (ValueError, TypeError):
            return Response(
                {"error": "Invalid GPS data"},
                status=status.HTTP_400_BAD_REQUEST
            )

class LatestMobileGPSAPIView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):

        try:
            # Get the latest GPS record for each device
            latest_record = (
                MobileGPSLocation.objects
                .filter(device_id=OuterRef("device_id"))
                .order_by("-gps_timestamp", "-id")
                .values("id")[:1]
            )

            # Get one latest record per device
            latest_locations = (
                MobileGPSLocation.objects
                .order_by()
                .values("device_id")
                .distinct()
                .annotate(
                    latest_id=Subquery(latest_record)
                )
                .values_list("latest_id", flat=True)
            )

            queryset = (
                MobileGPSLocation.objects
                .filter(id__in=latest_locations)
                .order_by("-gps_timestamp")
            )

            serializer = MobileGPSLocationSerializer(
                queryset,
                many=True
            )

            return Response(
                {
                    "success": True,
                    "count": len(serializer.data),
                    "devices": serializer.data
                }
            )

        except Exception as e:
            return Response(
                {
                    "success": False,
                    "error": str(e)
                },
                status=500
            )
