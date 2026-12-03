import { useState, useEffect, useRef } from "react";
import {
  getVehicles,
  getRouteHistory,
  getAllAssignedRoutes,
  getAssignedRouteByVehicle,
  createOrAssignRoute,
  patchAssignedRoute,
  deleteRouteAssignment,
} from "../api/fleetApi";

export default function AssignRoute() {
  const [vehiclesList, setVehiclesList] = useState([]);

  // Vehicle Selection State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [isVehicleDropdownOpen, setIsVehicleDropdownOpen] = useState(false);
  const vehicleDropdownRef = useRef(null);

  // Route Input & Tags for "Select Route"
  const [routeInputValue, setRouteInputValue] = useState("");
  const [selectedRouteTags, setSelectedRouteTags] = useState([]);
  const [isRouteDropdownOpen, setIsRouteDropdownOpen] = useState(false);
  const routeDropdownRef = useRef(null);

  // Default Route Selection State (Manual Dropdown)
  const [selectedDefaultRoute, setSelectedDefaultRoute] = useState("");
  const [activeDefaultRoute, setActiveDefaultRoute] = useState("");

  // Master Lists
  const [globalRouteOptions, setGlobalRouteOptions] = useState([]);
  const [allAssignedAssignments, setAllAssignedAssignments] = useState([]);

  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ type: "", text: "" });

  const normalizeStr = (val) => (val ?? "").toString().trim().toLowerCase();

  const getRouteName = (item) => {
    if (!item) return "";
    if (typeof item === "string") return item;
    return item.route_name || item.routeName || item.file_name || item.name || item.route || "";
  };

  const getFileName = (item) => {
    if (!item) return "No file";
    const fileField = item.file || item.kml_file || item.file_name;
    if (!fileField) return "No file";

    if (typeof fileField === "string") {
      const parts = fileField.split("/");
      return parts[parts.length - 1] || fileField;
    }
    return "No file";
  };

  const getVehicleNumber = (item) => {
    if (!item) return "";
    if (typeof item === "string") return item;
    if (item.assign_vehicle_number) return item.assign_vehicle_number;
    if (item.assign_vehicle) {
      if (typeof item.assign_vehicle === "object") {
        return item.assign_vehicle.vehicle_number || item.assign_vehicle.id || "";
      }
      const foundVeh = vehiclesList.find(
        (v) => v?.id?.toString() === item.assign_vehicle.toString()
      );
      if (foundVeh) return foundVeh.vehicle_number;
      return item.assign_vehicle;
    }
    return item.vehicle_number || item.vehicle || "";
  };

  const fetchAllAssignedRoutes = async () => {
    try {
      const data = await getAllAssignedRoutes();
      const parsedArray = Array.isArray(data) ? data : data?.results || data?.data || [];
      setAllAssignedAssignments(parsedArray);
      return parsedArray;
    } catch (err) {
      console.warn("Could not fetch all assigned routes:", err);
      return [];
    }
  };

  // Initial Load using fleetApi
  useEffect(() => {
    let ignore = false;

    async function loadInitialData() {
      try {
        const vehicleData = await getVehicles();
        if (!ignore && vehicleData) {
          const vList = Array.isArray(vehicleData) ? vehicleData : vehicleData.results || [];
          setVehiclesList(vList);
        }
      } catch (err) {
        console.warn("Could not fetch vehicles list:", err);
      }

      try {
        const routeData = await getRouteHistory();
        if (!ignore && routeData) {
          const parsedRoutes = Array.isArray(routeData)
            ? routeData
            : routeData?.results || routeData?.data || [];
          setGlobalRouteOptions(parsedRoutes);
        }
      } catch (err) {
        console.warn("Could not fetch route history:", err);
      }

      if (!ignore) {
        await fetchAllAssignedRoutes();
      }
    }

    loadInitialData();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (vehicleDropdownRef.current && !vehicleDropdownRef.current.contains(event.target)) {
        setIsVehicleDropdownOpen(false);
      }
      if (routeDropdownRef.current && !routeDropdownRef.current.contains(event.target)) {
        setIsRouteDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchAssignedRoutesForVehicle = async (vehicleNumber, latestAssignments = null) => {
    const trimmedVehicle = (vehicleNumber || "").toString().trim();
    if (!trimmedVehicle) return;

    const assignmentsSource = Array.isArray(latestAssignments)
      ? latestAssignments
      : allAssignedAssignments;

    setIsLoading(true);
    setStatusMessage({ type: "", text: "" });

    const normalizedTargetVehicle = normalizeStr(trimmedVehicle);

    const applyVehicleRoutesState = (apiRoutesArray) => {
      const localMatches = assignmentsSource.filter(
        (item) => normalizeStr(getVehicleNumber(item)) === normalizedTargetVehicle
      );

      const combinedRoutes = [...apiRoutesArray, ...localMatches].filter(
        (item) => normalizeStr(getVehicleNumber(item)) === normalizedTargetVehicle
      );

      const assignedNames = Array.from(
        new Set(combinedRoutes.map((r) => getRouteName(r)).filter(Boolean))
      );

      setSelectedRouteTags(assignedNames);

      const defaultRouteObj = combinedRoutes.find(
        (r) => r.status === "active" || r.is_active === true || r.is_default === true
      );

      const autoRouteName = defaultRouteObj
        ? getRouteName(defaultRouteObj)
        : assignedNames[0] || "";

      setActiveDefaultRoute(autoRouteName);
      setSelectedDefaultRoute("");
    };

    try {
      const data = await getAssignedRouteByVehicle(trimmedVehicle);

      let routesArray = [];
      if (Array.isArray(data)) {
        routesArray = data;
      } else if (Array.isArray(data?.results)) {
        routesArray = data.results;
      } else if (data) {
        routesArray = [data];
      }

      applyVehicleRoutesState(routesArray);
    } catch (err) {
      if (err?.response?.status === 404) {
        console.log(`No routes found for vehicle ${trimmedVehicle} (404 handled gracefully).`);
      } else {
        console.warn("Error fetching assigned routes:", err);
      }
      applyVehicleRoutesState([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectVehicle = (v) => {
    const vehicleNum = v.vehicle_number || v.id;
    setSelectedVehicle(v);
    setSearchTerm(`${vehicleNum}`);
    setIsVehicleDropdownOpen(false);
    fetchAssignedRoutesForVehicle(vehicleNum);
  };

  const handleClearVehicle = () => {
    setSearchTerm("");
    setSelectedVehicle(null);
    setSelectedRouteTags([]);
    setSelectedDefaultRoute("");
    setActiveDefaultRoute("");
    setStatusMessage({ type: "", text: "" });
  };

  const handleAddRouteTag = (routeName) => {
    const trimmed = routeName.trim();
    if (
      trimmed &&
      !selectedRouteTags.some((tag) => normalizeStr(tag) === normalizeStr(trimmed))
    ) {
      setSelectedRouteTags((prev) => [...prev, trimmed]);
    }
    setRouteInputValue("");
    setIsRouteDropdownOpen(false);
  };

  const handleRouteInputKeyDown = (e) => {
    if (e.key === "Enter" && routeInputValue.trim()) {
      e.preventDefault();
      handleAddRouteTag(routeInputValue);
    }
  };

  const handleRemoveRouteTag = async (routeName) => {
    setSelectedRouteTags((prev) => prev.filter((tag) => tag !== routeName));
    if (selectedDefaultRoute === routeName) {
      setSelectedDefaultRoute("");
    }

    const currentVehicle = (selectedVehicle?.vehicle_number || searchTerm).toString().trim();
    const assignmentToDelete = allAssignedAssignments.find(
      (item) =>
        normalizeStr(getVehicleNumber(item)) === normalizeStr(currentVehicle) &&
        normalizeStr(getRouteName(item)) === normalizeStr(routeName)
    );

    if (assignmentToDelete && assignmentToDelete.id) {
      try {
        setIsLoading(true);
        await deleteRouteAssignment(assignmentToDelete.id);

        setStatusMessage({
          type: "success",
          text: `Route "${routeName}" has been removed successfully.`,
        });
        const refreshed = await fetchAllAssignedRoutes();
        if (currentVehicle) {
          await fetchAssignedRoutesForVehicle(currentVehicle, refreshed);
        }
      } catch (error) {
        setStatusMessage({
          type: "error",
          text:
            error?.response?.data?.message ||
            error?.response?.data?.detail ||
            error.message ||
            "Failed to delete route.",
        });
      } finally {
        setIsLoading(false);
      }
    }
  };

  const filteredVehicles = vehiclesList.filter((v) => {
    if (!searchTerm.trim()) return true;
    const query = normalizeStr(searchTerm);
    return (
      normalizeStr(v.vehicle_number).includes(query) ||
      normalizeStr(v.id).includes(query)
    );
  });

  const allMasterRouteNames = Array.from(
    new Set(globalRouteOptions.map((r) => getRouteName(r)).filter(Boolean))
  );

  const filteredRoutes = allMasterRouteNames.filter((rName) => {
    if (!routeInputValue.trim()) return true;
    return normalizeStr(rName).includes(normalizeStr(routeInputValue));
  });

  const displayedTableData = allAssignedAssignments.filter((item) => {
    if (!searchTerm.trim()) return true;
    const itemVehicle = normalizeStr(getVehicleNumber(item));
    return itemVehicle.includes(normalizeStr(searchTerm));
  });

  const handleAssignRoute = async (e, customVehicle = null, customTargetRoute = null) => {
    if (e) e.preventDefault();

    const vehicleValue = (
      customVehicle ||
      selectedVehicle?.vehicle_number ||
      searchTerm
    )
      .toString()
      .trim();
    const targetRoute = (customTargetRoute || selectedDefaultRoute).toString().trim();

    if (!vehicleValue) {
      setStatusMessage({ type: "error", text: "Please select a vehicle." });
      return;
    }

    if (!targetRoute) {
      setStatusMessage({
        type: "error",
        text: "Please select a route from 'Select Default Route'.",
      });
      return;
    }

    const normalizedVehicle = normalizeStr(vehicleValue);
    const normalizedTarget = normalizeStr(targetRoute);

    // हा route आधीपासून दुसऱ्या कोणत्याही vehicle ला assign आहे का तपासा
    const routeAssignedToAnotherVehicle = allAssignedAssignments.find((item) => {
      const assignedVeh = normalizeStr(getVehicleNumber(item));
      const itemRoute = normalizeStr(getRouteName(item));
      return itemRoute === normalizedTarget && assignedVeh && assignedVeh !== normalizedVehicle;
    });

    if (routeAssignedToAnotherVehicle) {
      const otherVehicleName = getVehicleNumber(routeAssignedToAnotherVehicle);
      setStatusMessage({
        type: "error",
        text: `Route "${targetRoute}" is already assigned to vehicle "${otherVehicleName}". Same route cannot be assigned to another vehicle.`,
      });
      return;
    }

    setIsLoading(true);
    try {
      const matchedVehicle =
        selectedVehicle ||
        vehiclesList.find((v) => normalizeStr(v.vehicle_number) === normalizedVehicle);

      const vehicleIdOrValue = matchedVehicle?.id ?? vehicleValue;

      // 1. त्याच vehicle ला आधीपासून assign असलेला route शोधा
      // 2. नसेल तर त्याच route नावाचा unassigned / KML record (ज्यात vehicle रिकामे / NA आहे) शोधा
      const existingAssignment =
        allAssignedAssignments.find(
          (item) =>
            normalizeStr(getVehicleNumber(item)) === normalizedVehicle &&
            normalizeStr(getRouteName(item)) === normalizedTarget
        ) ||
        allAssignedAssignments.find(
          (item) =>
            !normalizeStr(getVehicleNumber(item)) &&
            normalizeStr(getRouteName(item)) === normalizedTarget
        );

      if (existingAssignment && existingAssignment.id) {
        await patchAssignedRoute(existingAssignment.id, {
          assign_vehicle: vehicleIdOrValue,
          vehicle: vehicleValue,
          status: "active",
          is_active: true,
          is_default: true,
        });
      } else {
        await createOrAssignRoute({
          assign_vehicle: vehicleIdOrValue,
          vehicle: vehicleValue,
          route: targetRoute,
          assigned_routes: selectedRouteTags,
          status: "active",
          is_active: true,
          is_default: true,
        });
      }

      setStatusMessage({
        type: "success",
        text: `Route "${targetRoute}" has been set as active for vehicle "${vehicleValue}"!`,
      });

      setActiveDefaultRoute(targetRoute);

      const refreshed = await fetchAllAssignedRoutes();
      await fetchAssignedRoutesForVehicle(vehicleValue, refreshed);
    } catch (error) {
      console.error("Assign Route Error:", error?.response?.data || error);
      setStatusMessage({
        type: "error",
        text:
          error?.response?.data?.message ||
          error?.response?.data?.detail ||
          error.message ||
          "An issue arose.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnassignRoute = async (item) => {
    if (!item || !item.id) return;
    setIsLoading(true);
    try {
      await patchAssignedRoute(item.id, {
        assign_vehicle: null,
        vehicle: null,
        status: "unassigned",
        is_active: false,
        is_default: false,
      });
      setStatusMessage({ type: "success", text: "Route unassigned successfully." });
      const refreshed = await fetchAllAssignedRoutes();
      if (searchTerm.trim()) {
        await fetchAssignedRoutesForVehicle(searchTerm.trim(), refreshed);
      }
    } catch (error) {
      setStatusMessage({
        type: "error",
        text:
          error?.response?.data?.message ||
          error?.response?.data?.detail ||
          error.message ||
          "Failed to unassign route.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col space-y-4">
        <h2 className="text-lg font-bold text-gray-800">Assign & Manage Vehicle Routes</h2>

        {statusMessage.text && (
          <div
            className={`p-3 rounded-lg text-sm font-medium ${
              statusMessage.type === "error"
                ? "bg-red-50 text-red-700 border border-red-200"
                : "bg-green-50 text-green-700 border border-green-200"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
          {/* 1. Select Vehicle/Sweeper Input */}
          <div className="relative" ref={vehicleDropdownRef}>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Vehicle/Sweeper
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                placeholder="Select Vehicle"
                value={searchTerm}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchTerm(val);
                  setSelectedVehicle(null);
                  setIsVehicleDropdownOpen(true);

                  const exactMatch = vehiclesList.find(
                    (v) => normalizeStr(v.vehicle_number) === normalizeStr(val)
                  );
                  if (exactMatch) {
                    fetchAssignedRoutesForVehicle(exactMatch.vehicle_number || exactMatch.id);
                  }
                }}
                onFocus={() => setIsVehicleDropdownOpen(true)}
                className="w-full p-2 pr-8 bg-white border border-gray-300 rounded text-sm text-gray-800 shadow-sm"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearVehicle}
                  className="absolute right-2 text-gray-400 hover:text-gray-600 font-bold text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {isVehicleDropdownOpen && (
              <ul className="absolute z-50 w-full mt-1 max-h-48 overflow-y-auto bg-white border border-gray-300 rounded shadow-lg">
                {filteredVehicles.map((v) => (
                  <li
                    key={v.id || v.vehicle_number}
                    onClick={() => handleSelectVehicle(v)}
                    className="px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer font-medium text-gray-800"
                  >
                    {v.vehicle_number}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 2. Select Route (Manual Typing + Tags + Dropdown) */}
          <div className="relative" ref={routeDropdownRef}>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Route
            </label>
            <div className="w-full p-1.5 bg-white border border-gray-300 rounded min-h-[40px] flex flex-wrap gap-1 items-center shadow-sm">
              {selectedRouteTags.map((rName, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 bg-gray-200 text-gray-800 border border-gray-300 text-xs px-2 py-1 rounded shadow-sm"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveRouteTag(rName);
                    }}
                    className="text-gray-500 hover:text-red-600 font-bold text-xs mr-0.5"
                  >
                    ✕
                  </button>
                  {rName}
                </span>
              ))}

              <input
                type="text"
                placeholder={
                  selectedRouteTags.length === 0 ? "Type or select routes..." : "Add more..."
                }
                value={routeInputValue}
                onChange={(e) => {
                  setRouteInputValue(e.target.value);
                  setIsRouteDropdownOpen(true);
                }}
                onFocus={() => setIsRouteDropdownOpen(true)}
                onKeyDown={handleRouteInputKeyDown}
                className="flex-grow p-1 text-sm outline-none bg-transparent min-w-[120px]"
              />
            </div>

            {isRouteDropdownOpen && (
              <ul className="absolute z-50 w-full mt-1 max-h-52 overflow-y-auto bg-white border border-gray-300 rounded shadow-lg divide-y divide-gray-100">
                {routeInputValue.trim() &&
                  !filteredRoutes.some(
                    (r) => normalizeStr(r) === normalizeStr(routeInputValue)
                  ) && (
                    <li
                      onClick={() => handleAddRouteTag(routeInputValue)}
                      className="px-3 py-2 text-sm cursor-pointer font-bold text-blue-600 hover:bg-blue-50"
                    >
                      "{routeInputValue.trim()}" (Press Enter)
                    </li>
                  )}
                {filteredRoutes.map((rName, idx) => (
                  <li
                    key={idx}
                    onClick={() => handleAddRouteTag(rName)}
                    className={`px-3 py-2 text-sm cursor-pointer font-medium ${
                      selectedRouteTags.includes(rName)
                        ? "bg-blue-100 text-blue-700 font-bold"
                        : "hover:bg-blue-50 text-gray-800"
                    }`}
                  >
                    {rName}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 3. Select Default Route (Manual Dropdown) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Default Route
            </label>
            <select
              value={selectedDefaultRoute}
              onChange={(e) => setSelectedDefaultRoute(e.target.value)}
              className="w-full p-2 bg-white border border-gray-300 rounded text-sm text-gray-800 shadow-sm"
            >
              <option value="">Select</option>
              {selectedRouteTags.map((rName, idx) => (
                <option key={idx} value={rName}>
                  {rName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={(e) => handleAssignRoute(e)}
              className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-300 text-white font-medium rounded text-sm transition-colors shadow-sm"
            >
              {isLoading ? "Assigning..." : "Assign"}
            </button>
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="flex justify-between items-center mb-4">
          {searchTerm && (
            <button
              type="button"
              onClick={handleClearVehicle}
              className="text-xs text-blue-600 hover:underline font-medium"
            >
              Show All Vehicles
            </button>
          )}
        </div>

        {displayedTableData.length === 0 ? (
          <div className="text-center py-8 font-bold text-red-400 text-sm">
            {searchTerm
              ? `No routes have been assigned to vehicle "${searchTerm}".`
              : "No routes have been assigned to any vehicle yet."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b text-gray-700 font-bold">
                  <th className="p-3">Sr.NO.</th>
                  <th className="p-3">Assign Vehicle</th>
                  <th className="p-3">KML File</th>
                  <th className="p-3">Route Name</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {displayedTableData.map((item, index) => {
                  const assignedVehicleNum = getVehicleNumber(item);
                  const routeName = getRouteName(item);
                  const fileName = getFileName(item);

                  const hasVehicle = Boolean(
                    assignedVehicleNum && assignedVehicleNum.toString().trim() !== ""
                  );
                  const isRouteActive =
                    hasVehicle &&
                    (item.status === "active" ||
                      item.is_active === true ||
                      item.is_default === true);

                  return (
                    <tr
                      key={item.id || index}
                      className={
                        isRouteActive ? "bg-blue-50/60 font-semibold" : "hover:bg-gray-50"
                      }
                    >
                      <td className="p-3 text-gray-500">{index + 1}</td>
                      <td className="p-3 font-bold text-gray-800">
                        {assignedVehicleNum || "NA"}
                      </td>
                      <td className="p-3 font-medium text-gray-600">{fileName}</td>
                      <td className="p-3 text-blue-600 font-medium">{routeName}</td>
                      <td className="p-3">
                        {isRouteActive ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-800">
                            ACTIVE
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUnassignRoute(item)}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600 hover:bg-red-100 hover:text-red-700 transition-colors"
                          >
                            INACTIVE
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}