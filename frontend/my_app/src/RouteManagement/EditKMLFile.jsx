import { useState, useEffect, useRef } from "react";
import MapView from "../components/MapView"; 
import { Plus, ArrowUp, ArrowDown } from "lucide-react";  
import { getVehicles, getRouteHistory, getAssignedRouteByVehicle, uploadKmlFile, saveRouteDetails} from "../api/fleetApi";

export default function EditKMLFile() {
  const [vehiclesList, setVehiclesList] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [isVehicleDropdownOpen, setIsVehicleDropdownOpen] = useState(false);
  const vehicleDropdownRef = useRef(null);
  const [routeNameInput, setRouteNameInput] = useState(""); 
  const [defaultRoute, setDefaultRoute] = useState("");
  const [routeOptions, setRouteOptions] = useState(""); 
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [routePoints, setRoutePoints] = useState([]);
  const [mapLocations, setMapLocations] = useState([]);
  const [activePointIndex, setActivePointIndex] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 30;
  const [assignedRoute, setAssignedRoute] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ type: "", text: "" });
  const isDraggingRef = useRef(false);
  const [mapCenterKey, setMapCenterKey] = useState(0);

  // Navin states for Create New Route & New Route Name
  const [isCreatingNewRoute, setIsCreatingNewRoute] = useState(false);
  const [newRouteNameInput, setNewRouteNameInput] = useState("");

  const extractRouteName = (item) => {
    if (!item) return "";
    if (typeof item === "string") return item;
    return (
      item.route_name ||
      item.routeName ||
      item.route ||
      item.file_name ||
      item.name ||
      ""
    );
  };

  const extractVehicleNumber = (item) => {
    if (!item) return "";
    if (typeof item === "string") return item;
    return item.vehicle_number || item.vehicle || item.id || "";
  };

  useEffect(() => {
    if (statusMessage.text) {
      const timer = setTimeout(() => {
        setStatusMessage({ type: "", text: "" });
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [statusMessage.text]);

  useEffect(() => {
    const coords = routePoints.map((pt, idx) => ({
      lat: Number(pt.lat) || 0,
      lng: Number(pt.lng) || 0,
      name: pt.name && pt.name.trim() !== "" ? pt.name.trim() : "",
      seg: pt.seg || 0,
      isNew: pt.isNew || false,
      index: idx,
    }));
    setMapLocations(coords);
  }, [routePoints]);

  useEffect(() => {
    let ignore = false;
    async function loadInitialData() {
      try {
        const vehicleData = await getVehicles();
        if (!ignore) {
          const vehicleArray = Array.isArray(vehicleData)
            ? vehicleData
            : vehicleData?.results || [];
          setVehiclesList(vehicleArray);
        }
      } catch (err) {
        console.warn("Could not fetch vehicles list:", err);
      }
      try {
        const response = await getRouteHistory();
        if (response .ok) {
          const routeData = await response.json();
          if (!ignore) {
            const parsedRoutes = Array.isArray(routeData)
              ? routeData
              : routeData?.results || routeData?.data || [];
            const routeNames = parsedRoutes
              .map((r) => extractRouteName(r))
              .filter(Boolean);
            if (routeNames.length > 0) {
              setRouteOptions((prev) =>
                Array.from(new Set([...prev, ...routeNames]))
              );
            }
          }
        }
      } catch (err) { 
        console.warn("Could not fetch route history:", err);
      }
    }
    loadInitialData();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        vehicleDropdownRef.current &&
        !vehicleDropdownRef.current.contains(event.target)
      ) {
        setIsVehicleDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredVehicles = vehiclesList.filter((v) => {
    if (!searchTerm.trim()) return true;
    const query = searchTerm.toLowerCase().trim();
    const vehicleNum = (v.vehicle_number || "").toString().toLowerCase();
    const vehicleId = (v.id || "").toString().toLowerCase();

    return vehicleNum.includes(query) || vehicleId.includes(query);
  });

  const normalizeCoordinates = (rawCoords) => {
    if (typeof rawCoords === "string") {
      try {
        rawCoords = JSON.parse(rawCoords);
      } catch (e) {
        console.error("Coordinate parse error:", e);
        return [];
      }
    }
    if (!Array.isArray(rawCoords)) return [];

    let mapped = rawCoords.map((pt, idx) => {
      let lat = 0;
      let lng = 0;
      let seg = 0;
      let name = "";

      if (Array.isArray(pt)) {
        lat = Number(pt[0]);
        lng = Number(pt[1]);
      } else if (typeof pt === "object" && pt !== null) {
        lat = Number(pt.lat || pt.latitude || 0);
        lng = Number(pt.lng || pt.longitude || 0);
        seg = pt.seg || pt.segment || 0;
        name = pt.name || pt.type || "";
      }

      return { lat, lng, seg, name, isNew: false };
    });

    const halfLength = Math.floor(mapped.length / 2);
    if (mapped.length > 2 && mapped.length % 2 === 0) {
      const firstHalf = JSON.stringify(mapped.slice(0, halfLength).map(p => [p.lat, p.lng]));
      const secondHalf = JSON.stringify(mapped.slice(halfLength).map(p => [p.lat, p.lng]));
      
      if (firstHalf === secondHalf) {
        mapped = mapped.slice(0, halfLength);
      }
    }

    const cleanPoints = mapped.filter((pt, index, self) => {
      if (index === 0) return true;
      const prev = self[index - 1];
      return prev.lat !== pt.lat || prev.lng !== pt.lng;
    });

    return cleanPoints.map((pt, idx) => ({
      ...pt,
      name: idx === 0 ? "Route Start" : idx === cleanPoints.length - 1 ? "Route End" : (pt.name || "")
    }));
  };

  const fetchAssignedRouteForVehicle = async (vehicleNumber) => {
    if (!vehicleNumber) return;

    setIsLoading(true);
    setStatusMessage({ type: "", text: "" }); 
    try {
      // 1. Specific vehicle sathi assigned route fetch kara
      const assignData = await getAssignedRouteByVehicle(vehicleNumber);
      const routesArray = Array.isArray(assignData) ? assignData : assignData ? [assignData] : [];
      if (routesArray.length === 0) {
        setRoutePoints([]);
        setRouteNameInput("");
        setAssignedRoute(null);
        throw new Error(`No assigned route ${vehicleNumber}.`);
      }

      // 2. Fakt tyaich vehicle number cha active route filter kara (jyamule dusrya vehicle cha route disnar nahi)
      const cleanTargetVehicle = vehicleNumber.toString().trim().toLowerCase();
      const exactVehicleMatchRoutes = routesArray.filter((r) => {
        const rVeh = (r.vehicle || r.vehicle_number || "").toString().trim().toLowerCase();
        return rVeh === cleanTargetVehicle;
      });

      const validRoutes = exactVehicleMatchRoutes.length > 0 ? exactVehicleMatchRoutes : routesArray;

      let activeRouteObj = validRoutes.find((r) => r.is_default === true || r.is_active === true);
      if (!activeRouteObj) {
        activeRouteObj = validRoutes[validRoutes.length - 1];
      }

      const assignedRouteName = extractRouteName(activeRouteObj);
      if (!assignedRouteName) {
        throw new Error("Active default route name could not be resolved.");
      }
      setRouteNameInput(assignedRouteName);
      
      // 3. Route History madhun exact route name match karun coordinates aana
      const historyData = await getRouteHistory();
      if (historyData) {
        const parsedHistory = Array.isArray(historyData)
          ? historyData
          : historyData?.results || historyData?.data || [];
        
        const matchedRoute = parsedHistory.find((r) => extractRouteName(r).trim().toLowerCase() === assignedRouteName.trim().toLowerCase());
        if (matchedRoute) {
          const dataToNormalize = matchedRoute.detailed_points && matchedRoute.detailed_points.length > 0
            ? matchedRoute.detailed_points
            : matchedRoute.coordinates;
          if (dataToNormalize) {
            const structuredPts = normalizeCoordinates(dataToNormalize);
            if (structuredPts.length > 0) {
              setRoutePoints(structuredPts);
              setMapCenterKey((prev) => prev + 1);
              setSelectedRouteId(matchedRoute.id || null);
              setCurrentPage(1);
              setAssignedRoute({
                vehicle_number: vehicleNumber,
                route_name: assignedRouteName,
                total_points: structuredPts.length,
              });
              setStatusMessage({
                type: "success",
                text: ` ${vehicleNumber} Active Default Route "${assignedRouteName}" (${structuredPts.length} points)`,
              });
              setIsLoading(false);
              return;
            }
          }
        }
      }

      const activeDataToNormalize = activeRouteObj.detailed_points && activeRouteObj.detailed_points.length > 0
        ? activeRouteObj.detailed_points
        : activeRouteObj.coordinates;
      if (activeDataToNormalize) {
        const structuredPts = normalizeCoordinates(activeDataToNormalize);
        if (structuredPts.length > 0) {
          setRoutePoints(structuredPts);
          setMapCenterKey((prev) => prev + 1);
          setCurrentPage(1);
          setAssignedRoute({
            vehicle_number: vehicleNumber,
            route_name: assignedRouteName,
            total_points: structuredPts.length,
          });
          setStatusMessage({
            type: "success",
            text: `${vehicleNumber} Active Default Route "${assignedRouteName}" (${structuredPts.length} points)`,
          });
          return;
        }
      }
      throw new Error(`Active Default Route "${assignedRouteName}" assigned to ${vehicleNumber}, but no coordinates found in route history.`);
    } catch (error) {
      console.warn("Fetch vehicle route notice:", error.message);
      setStatusMessage({
        type: "error",
        text: error.message || "Failed to load vehicle route from database.",
      });
      setRoutePoints([]);
      setRouteNameInput("");
      setAssignedRoute(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectVehicle = (v) => {
    const vehicleNum = extractVehicleNumber(v);
    setSelectedVehicle(v);
    setSearchTerm(vehicleNum);
    setIsVehicleDropdownOpen(false);
    fetchAssignedRouteForVehicle(vehicleNum);
  };

  const handlePointChange = (globalIndex, field, value) => {
    setActivePointIndex(globalIndex);
    const updated = [...routePoints];
    updated[globalIndex] = {
      ...updated[globalIndex],
      [field]: field === "lat" || field === "lng" || field === "seg" ? Number(value) : value,
    };
    setRoutePoints(updated);
  };

  const handleAddPointBelow = (globalIndex) => {
    const updated = [...routePoints];
    const currentPt = updated[globalIndex] || { lat: 18.56, lng: 73.92 };
    const newPt = {
      lat: Number((currentPt.lat + 0.0001).toFixed(6)),
      lng: Number((currentPt.lng + 0.0001).toFixed(6)),
      seg: currentPt.seg || 0,
      name: "",
      isNew: true,
    };
    updated.splice(globalIndex + 1, 0, newPt);
    setRoutePoints(updated);
    setActivePointIndex(globalIndex + 1);
  };

  const handleMoveUp = (globalIndex) => {
    if (globalIndex === 0) return;
    const updated = [...routePoints];
    const temp = updated[globalIndex];
    updated[globalIndex] = updated[globalIndex - 1];
    updated[globalIndex - 1] = temp;
    setRoutePoints(updated);
    setActivePointIndex(globalIndex - 1);
  };

  const handleMoveDown = (globalIndex) => {
    if (globalIndex === routePoints.length - 1) return;
    const updated = [...routePoints];
    const temp = updated[globalIndex];
    updated[globalIndex] = updated[globalIndex + 1];
    updated[globalIndex + 1] = temp;
    setRoutePoints(updated);
    setActivePointIndex(globalIndex + 1);
  };

  const handleDeletePoint = (globalIndex) => {
    const updated = routePoints.filter((_, idx) => idx !== globalIndex);
    setRoutePoints(updated);
    setActivePointIndex(null);
  };

  // Map click (lat, lng) chya saglyat javalcha point index shodhnare helper
  const findNearestPointIndex = (points, lat, lng) => {
    if (!points || points.length === 0) return -1;

    let nearestIdx = -1;
    let minDistSq = Infinity;

    points.forEach((pt, idx) => {
      const ptLat = Number(pt.lat);
      const ptLng = Number(pt.lng);
      if (isNaN(ptLat) || isNaN(ptLng)) return;

      const dLat = ptLat - lat;
      const dLng = ptLng - lng;
      const distSq = dLat * dLat + dLng * dLng;

      if (distSq < minDistSq) {
        minDistSq = distSq;
        nearestIdx = idx;
      }
    });

    return nearestIdx;
  };

  const handleMapClick = (lat, lng) => {
    if (isDraggingRef.current) return;

    const newPt = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      seg: 0,
      name: "",
      isNew: true,
    };

    setRoutePoints((prev) => {
      const updated = [...prev];
      if (updated.length === 0) {
        setActivePointIndex(0);
        return [newPt];
      }

      const nearestIndex = findNearestPointIndex(updated, lat, lng);
      const targetIndex = nearestIndex >= 0 ? nearestIndex : updated.length;
      const safeIndex = Math.max(0, Math.min(targetIndex, updated.length));

      updated.splice(safeIndex, 0, newPt);
      setActivePointIndex(safeIndex);
      return updated;
    });
  };

  const handlePointDrag = (index, newLat, newLng) => {
    isDraggingRef.current = true;
    setRoutePoints((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        lat: Number(newLat.toFixed(6)),
        lng: Number(newLng.toFixed(6)), 
      };
      return updated;
    });
    setActivePointIndex(index);
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 300);
  };

  // Create New Route Handler
  const handleCreateNewRoute = () => {
    if (!newRouteNameInput.trim()) {
      setStatusMessage({ type: "error", text: "Please enter a new route name." });
      return;
    }
    setRouteNameInput(newRouteNameInput.trim());
    setRoutePoints([]);
    setSelectedRouteId(null);
    setAssignedRoute(null);
    setIsCreatingNewRoute(false);
    setNewRouteNameInput("");
    setStatusMessage({
      type: "success",
      text: `Navin Route "${newRouteNameInput.trim()}" Map is ready... Click on the map to add points.`,
    });
  };

  const handleSaveKmlToDatabase = async () => {
    const vehicleValue = selectedVehicle
      ? extractVehicleNumber(selectedVehicle)
      : searchTerm.trim();
    const activeRoute = (routeNameInput || defaultRoute || "").trim();

    if (!activeRoute || routePoints.length === 0) {
      setStatusMessage({
        type: "error",
        text: "Please enter a route name and add/load route points first.",
      });
      return false;
    }

    setIsLoading(true);

    const detailedCoordsPayload = routePoints.map((pt) => ({
      lat: Number(pt.lat),
      lng: Number(pt.lng),
      seg: Number(pt.seg || 0),
      name: pt.name || "",
    }));

    const payload = {
      vehicle_number: vehicleValue || null,
      route_name: activeRoute,
      coordinates: detailedCoordsPayload,
      detailed_points: routePoints,
    };

    try {
      await saveRouteDetails(payload);

      const savedPoints = routePoints.map((pt) => ({ ...pt, isNew: false }));
      setRoutePoints(savedPoints);
      setAssignedRoute({
        vehicle_number: vehicleValue || null,
        route_name: activeRoute,
        total_points: routePoints.length,
      });

      setStatusMessage({
        type: "success",
        text: vehicleValue
          ? `Route "${activeRoute}" Successfully Saved with Detailed Points for Vehicle "${vehicleValue}"!`
          : `Route "${activeRoute}" Successfully Saved with Detailed Points!`,
      });
      return true;
    } catch (error) {
      console.error("Save Route Error:", error);
      setStatusMessage({
        type: "error",
        text: error.message || "Not Be Saved. Please try Again Later.",
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // Save & Extract KML Handler
  const handleSaveRoute = async () => {
    const success = await handleSaveKmlToDatabase();
    if (success) {
      setStatusMessage({
        type: "success",
        text: `Saved successfully...`,
      });
    }
  };

  const handleExportKml = () => {
    if (routePoints.length === 0) {
      setStatusMessage({ 
        type: "error", 
        text: "No route points available to export!" 
      });
      return;
    }

    // KML File Generation & Download
    let kmlContent = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    kmlContent += `<kml xmlns="http://www.opengis.net/kml/2.2">\n`;
    kmlContent += `<Document>\n`;
    kmlContent += `<name>${routeNameInput || "Exported_Route"}</name>\n`;
    kmlContent += `<Placemark>\n`;
    kmlContent += `<name>Route Path</name>\n`;
    kmlContent += `<LineString>\n`;
    kmlContent += `<coordinates>\n`;
    kmlContent += routePoints.map(pt => `${pt.lng},${pt.lat},0`).join("\n");
    kmlContent += `\n</coordinates>\n`;
    kmlContent += `</LineString>\n`;
    kmlContent += `</Placemark>\n`;
    kmlContent += `</Document>\n`;
    kmlContent += `</kml>`;

    const blob = new Blob([kmlContent], { type: "application/vnd.google-earth.kml+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${routeNameInput || "route"}.kml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage({
      type: "success",
      text: `KML file successfully exported and downloaded!`,
    });
  };

  const totalPages = Math.ceil(routePoints.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentTablePoints = routePoints.slice(
    startIndex,
    startIndex + itemsPerPage
  );

  return (
    <div className="bg-white p-5 rounded-xl shadow-md mb-6 border border-gray-100 flex flex-col space-y-6">
      {/* Top Controls Header */}
      <div>
        <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
          <div className="flex flex-wrap items-end gap-4">
            {/* Vehicle Search Input */}
            <div className="relative min-w-[220px]" ref={vehicleDropdownRef}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Vehicle Name / Number
              </label>
              <input
                type="text"
                placeholder="Search Vehicle No..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setSelectedVehicle(null);
                  setIsVehicleDropdownOpen(true);
                }}
                onFocus={() => setIsVehicleDropdownOpen(true)}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm text-gray-800"
              />

              {isVehicleDropdownOpen && (
                <ul className="absolute z-50 w-full mt-1 max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg">
                  {filteredVehicles.length > 0 ? (
                    filteredVehicles.map((v) => {
                      const vNum = extractVehicleNumber(v);
                      return (
                        <li
                          key={v.id || vNum}
                          onClick={() => handleSelectVehicle(v)}
                          className="px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 cursor-pointer border-b border-gray-100 last:border-0"
                        >
                          <span className="font-medium">{vNum}</span>{" "}
                          {v.id && (
                            <span className="text-xs text-gray-400">
                              (ID: {v.id})
                            </span>
                          )}
                        </li>
                      );
                    })
                  ) : (
                    <li className="px-4 py-2 text-sm text-gray-400">
                      No matching vehicles
                    </li>
                  )}
                </ul>
              )}
            </div>

            {/* Route Name Input */}
            <div className="min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Assigned Route Name
              </label>
              <input
                type="text"
                placeholder="Enter route name..."
                value={routeNameInput}
                onChange={(e) => setRouteNameInput(e.target.value)}
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm text-gray-800"
              />
            </div>

            {/* Create New Route Section Button / Modal input */}
            <div className="flex items-center gap-2">
              {!isCreatingNewRoute ? (
                <button
                  type="button"
                  onClick={() => setIsCreatingNewRoute(true)}
                  className="px-3 py-2 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700 transition"
                >
                  Create New Route
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-purple-50 p-2 border border-purple-200 rounded-lg">
                  <input
                    type="text"
                    placeholder="New Route Name..."
                    value={newRouteNameInput}
                    onChange={(e) => setNewRouteNameInput(e.target.value)}
                    className="p-1.5 bg-white border border-purple-300 rounded text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateNewRoute}
                    className="px-2.5 py-1.5 bg-purple-600 text-white text-xs font-semibold rounded hover:bg-purple-700"
                  >
                    Start
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreatingNewRoute(false)}
                    className="px-2 py-1.5 bg-gray-200 text-gray-700 text-xs font-semibold rounded hover:bg-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons (Separated Save and Export) */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveRoute}
              disabled={isLoading || routePoints.length === 0}
              className="px-3 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 disabled:bg-gray-300 transition"
            >
              {isLoading ? "Saving..." : "Save Route"}
            </button>

            <button
              onClick={handleExportKml}
              disabled={isLoading || routePoints.length === 0}
              className="px-3 py-2 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 disabled:bg-gray-300 transition"
            >
              {isLoading ? "Processing..." : "Export KML"}
            </button>
          </div>
        </div>

        {/* Status Message Display */}
        {statusMessage.text && (
          <div
            className={`p-3 rounded-lg text-xs font-medium mb-3 flex items-center justify-between ${
              statusMessage.type === "success"
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-red-50 text-red-700 border border-red-200"
            }`}
          >
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={() => setStatusMessage({ type: "", text: "" })}
              className={`ml-2 text-sm font-bold opacity-70 hover:opacity-100 transition ${
                statusMessage.type === "success" ? "text-emerald-800" : "text-red-800"
              }`}
              title="Dismiss"
            >
              ✕
            </button>
          </div>
        )}

        {/* Points Table */}
        <div className="bg-white text-gray-800 rounded-lg p-3 shadow-md border border-gray-200">
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-gray-600 font-semibold bg-gray-50">
                  <th className="p-2.5 text-center w-12">Sr.No</th>
                  <th className="p-2.5">Latitude</th>
                  <th className="p-2.5">Longitude</th>
                  <th className="p-2.5 text-center w-16">Seg</th>
                  <th className="p-2.5">Type/Name</th>
                  <th className="p-2.5 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {currentTablePoints.length === 0 ? (
                  <tr>
                    <td
                      colSpan="6"
                      className="text-center py-6 text-gray-400 font-medium"
                    >
                      No points loaded. Select a vehicle, create a new route, or click on the map.
                    </td>
                  </tr>
                ) : (
                  currentTablePoints.map((pt, offset) => {
                    const globalIdx = startIndex + offset;
                    const isSelected = activePointIndex === globalIdx;
                    return (
                      <tr
                        key={globalIdx}
                        onClick={() => setActivePointIndex(globalIdx)}
                        className={`transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-blue-50 font-semibold border-l-4 border-blue-600"
                            : "hover:bg-gray-50"
                        }`}
                      >
                        <td className="p-2 text-center">
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-bold text-[11px] shadow ${
                              isSelected
                                ? "bg-amber-500 text-white animate-pulse"
                                : "bg-blue-600 text-white"
                            }`}
                          >
                            {globalIdx + 1}
                          </span>
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={pt.lat}
                            onFocus={() => setActivePointIndex(globalIdx)}
                            onChange={(e) =>
                              handlePointChange(
                                globalIdx,
                                "lat",
                                e.target.value
                              )
                            }
                            className="w-full bg-white border border-gray-300 rounded px-2.5 py-1 text-xs text-gray-800 focus:outline-none focus:border-blue-500 font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={pt.lng}
                            onFocus={() => setActivePointIndex(globalIdx)}
                            onChange={(e) =>
                              handlePointChange(
                                globalIdx,
                                "lng",
                                e.target.value
                              )
                            }
                            className="w-full bg-white border border-gray-300 rounded px-2.5 py-1 text-xs text-gray-800 focus:outline-none focus:border-blue-500 font-mono"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <input
                            type="number"
                            value={pt.seg}
                            onFocus={() => setActivePointIndex(globalIdx)}
                            onChange={(e) =>
                              handlePointChange(
                                globalIdx,
                                "seg",
                                e.target.value
                              )
                            }
                            className="w-full text-center bg-white border border-gray-300 rounded px-1.5 py-1 text-xs text-gray-800 focus:outline-none focus:border-blue-500"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={pt.name}
                            placeholder="Type/Name"
                            onFocus={() => setActivePointIndex(globalIdx)}
                            onChange={(e) =>
                              handlePointChange(
                                globalIdx,
                                "name",
                                e.target.value
                              )
                            }
                            className="w-full bg-white border border-gray-300 rounded px-2.5 py-1 text-xs text-gray-800 focus:outline-none focus:border-blue-500 placeholder-gray-400"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <div className="flex items-center justify-center gap-2 text-sm font-bold">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddPointBelow(globalIdx);
                              }}
                              className="text-gray-400 hover:text-green-600 transition"
                              title="Add Point Below"
                            >
                              <Plus size={18} strokeWidth={2.5} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveUp(globalIdx);
                              }}
                              disabled={globalIdx === 0}
                              className="text-gray-400 hover:text-blue-600 disabled:opacity-30 transition"
                              title="Move Up"
                            >
                              <ArrowUp size={18} strokeWidth={2.5} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveDown(globalIdx);
                              }}
                              disabled={globalIdx === routePoints.length - 1}
                              className="text-gray-400 hover:text-blue-600 disabled:opacity-30 transition"
                              title="Move Down"
                            >
                              <ArrowDown size={18} strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeletePoint(globalIdx);
                              }}
                              className="text-gray-400 hover:text-red-600 transition"
                              title="Delete Point"
                            >
                              ✕
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between items-center pt-3 mt-2 border-t border-gray-200 text-xs text-gray-500">
            <span>
              Showing {routePoints.length > 0 ? startIndex + 1 : 0}-
              {Math.min(startIndex + itemsPerPage, routePoints.length)} of{" "}
              {routePoints.length} points
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded disabled:opacity-40 transition"
              >
                &lt; Prev
              </button>
              <span className="font-semibold text-gray-700">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((p) => Math.min(p + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded disabled:opacity-40 transition"
              >
                Next &gt;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Embedded Map Section */}
      <div className="w-full">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm font-semibold text-gray-700">
            Route Preview Map
          </span>
          {assignedRoute && (
            <span className="text-xs text-gray-500">
              Assigned: {assignedRoute.route_name} ({assignedRoute.vehicle_number})
            </span>
          )}
        </div>
        <div className="h-[700px] w-full rounded-lg overflow-hidden border border-gray-100 shadow-inner">
          <MapView
            key={mapCenterKey}
            locations={mapLocations}
            highlightedIndex={activePointIndex}
            editable={true}
            isDraggingRef={isDraggingRef} 
            onMapClick={handleMapClick}
            onPointDrag={handlePointDrag}
            onSelectPoint={(idx) => {
              activePointIndexRef.current = idx;
              setActivePointIndex(idx);
            }}
          />
        </div>
      </div>
    </div>
  );
} 