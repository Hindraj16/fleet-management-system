from rest_framework.routers import DefaultRouter, path
from .views import (MobileGPSAPIView, LatestMobileGPSAPIView, VehicleViewSet, GPSLocationViewSet, RouteViewSet, RouteHistoryViewSet, AssignedRouteViewSet,)
from django.urls import include, path
router = DefaultRouter()

router.register(r"vehicles", VehicleViewSet, basename="vehicle")
router.register(r"gps-locations", GPSLocationViewSet, basename="gps-location")
router.register(r'upload-route', RouteViewSet, basename='upload-route')
router.register(r'route-history', RouteHistoryViewSet, basename='route-history')
router.register(r'assign-route', AssignedRouteViewSet, basename='assign-route')
router.register(r'assigned-routes', AssignedRouteViewSet, basename='assigned-route')

urlpatterns = [
    path("mobile-gps/", MobileGPSAPIView.as_view(), name="mobile-gps"),
    path("mobile-gps/latest/",LatestMobileGPSAPIView.as_view(),name="latest-mobile-gps"),
    path("", include(router.urls)),
]