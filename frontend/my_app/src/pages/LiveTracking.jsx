import { useEffect, useState, useCallback, useRef } from "react";
import { getVehicles, getGPSLocations, getAssignedRouteByVehicle } from "../api/fleetApi";
import MapView from "../components/MapView";
 
export default function LiveTracking() {
  const [isTracking, setIsTracking] = useState(false);
  const [vehiclesList, setVehiclesList] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState(""); 
  const [selectedVehicleNumber, setSelectedVehicleNumber] = useState("");
  const [gpsPoints, setGpsPoints] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [liveMarkerPosition, setLiveMarkerPosition] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [useDateFilter, setUseDateFilter] = useState(true);
  const [startDate, setStartDate] = useState("2026-10-12T00:00");
  const [endDate, setEndDate] = useState("2026-10-12T23:59");
  const [playbackState, setPlaybackState] = useState("STOPPED");
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1000); // ms per step (default 1.0x)

  // Load vehicles list on mount
  useEffect(() => {
    let ignore = false;
    async function loadVehicles() {
      try {
        const data = await getVehicles();
        if (!ignore && Array.isArray(data) && data.length > 0) {
          setVehiclesList(data);
        }
      } catch (err) {
        console.warn("Could not fetch vehicles list:", err);
      }
    }
    loadVehicles();
    return () => {
      ignore = true;
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const parsePoint = (pt) => {
    if (!pt) return null;
    if (Array.isArray(pt) && pt.length >= 2) {
      const lat = parseFloat(pt[0]);
      const lng = parseFloat(pt[1]);
      return !isNaN(lat) && !isNaN(lng) ? { lat, lng, name: "" } : null;
    }
    if (typeof pt === "object") {
      const lat = parseFloat(pt.latitude ?? pt.lat);
      const lng = parseFloat(pt.longitude ?? pt.lng);
      const name = pt.name || pt.type || "";
      return !isNaN(lat) && !isNaN(lng) ? { lat, lng, name } : null;
    }
    return null;
  };

  const processDatabaseCoordinates = (rawCoords) => {
    if (!rawCoords) return [];
    let items = rawCoords;
    if (typeof items === "string") {
      try {
        items = JSON.parse(items);
      } catch (e) {
        console.error("JSON parse error for coordinates:", e);
        return [];
      }
    }
    if (!Array.isArray(items)) return [];
    if (items.length > 0 && typeof items[0] === "object" && items[0] !== null && !Array.isArray(items[0])) {
      return items.map(parsePoint).filter(Boolean);
    }
    if (Array.isArray(items[0]) && (Array.isArray(items[0][0]) || typeof items[0][0] === "object")) {
      const flat = [];
      items.forEach(seg => {
        if (Array.isArray(seg)) {
          seg.forEach(pt => {
            const parsed = parsePoint(pt);
            if (parsed) flat.push(parsed);
          });
        }
      });
      return flat;
    }

    return items.map(parsePoint).filter(Boolean);
  };

  const fetchVehicleRouteAndLocations = useCallback(
    async (targetVehicleId = selectedVehicleId, targetVehicleNum = selectedVehicleNumber) => {
      if (!targetVehicleId && !targetVehicleNum) {
        setError("Please select vehicle");
        return;
      }
      try {
        setLoading(true);
        setError("");
        setPlaybackState("STOPPED");
        setPlaybackIndex(0);
        setLiveMarkerPosition(null);
        setRouteCoordinates([]);
        let routeFound = false;

        const cleanVehicleNum = targetVehicleNum.toString().trim().toLowerCase();
        const cleanVehicleId = targetVehicleId.toString().trim();

        // 1. Assigned Route Fetch करा
        try {
          const assignedData = await getAssignedRouteByVehicle(cleanVehicleNum || cleanVehicleId);
          const assignedArray = Array.isArray(assignedData) ? assignedData : assignedData ? [assignedData] : [];

          const activeAssigned =
            assignedArray.find(
              (r) => r && (r.is_active === true || r.is_default === true || r.is_active === 1 || r.is_default === 1)
            ) || assignedArray[0];

          if (activeAssigned) {
            const targetCoords =
              activeAssigned.detailed_points && activeAssigned.detailed_points.length > 0
                ? activeAssigned.detailed_points
                : activeAssigned.coordinates;

            if (targetCoords) {
              const coords = processDatabaseCoordinates(targetCoords);
              if (coords.length > 0) {
                setRouteCoordinates(coords);
                routeFound = true;
              }
            }
          }
        } catch (e) {
          console.warn("Could not fetch assigned route by vehicle:", e);
        }

        if (!routeFound) {
          setRouteCoordinates([]);
          setError(`No Route Assigned : ${targetVehicleNum || targetVehicleId}`);
        }

        // 2. GPS Locations Fetch करा
        const sDate = useDateFilter ? startDate : null;
        const eDate = useDateFilter ? endDate : null;
        const gpsData = await getGPSLocations(targetVehicleId, sDate, eDate);
        let parsedGPS = Array.isArray(gpsData) ? gpsData : gpsData?.results || [];
        parsedGPS.sort((a, b) => new Date(a.gps_timestamp) - new Date(b.gps_timestamp));
        setGpsPoints(parsedGPS);

      } catch (err) {
        console.error("API Error:", err);
        setError("An error occurred while retrieving data..");
        setRouteCoordinates([]);
        setGpsPoints([]); 
      } finally {
        setLoading(false);
      }
    },
    [selectedVehicleId, selectedVehicleNumber, useDateFilter, startDate, endDate]
  );

  useEffect(() => {
    let timer = null;
    if (playbackState === "PLAYING" && gpsPoints.length > 0) {
      timer = setInterval(() => {
        setPlaybackIndex((prevIndex) => {
          if (prevIndex < gpsPoints.length - 1) {
            return prevIndex + 1;
          } else {
            clearInterval(timer);
            setPlaybackState("STOPPED");
            return prevIndex;
          }
        });
      }, playbackSpeed);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [playbackState, gpsPoints, playbackSpeed]);

  useEffect(() => {
    if (gpsPoints.length > 0 && gpsPoints[playbackIndex]) {
      setLiveMarkerPosition(gpsPoints[playbackIndex]);
    }
  }, [playbackIndex, gpsPoints]);

  const handlePlayPauseResumeClick = () => {
    if (gpsPoints.length === 0) {
      setError("No GPS Location.");
      return;
    }
    setError("");
    if (playbackState === "STOPPED") {
      setPlaybackIndex(0);
      setPlaybackState("PLAYING");
    } else if (playbackState === "PLAYING") {
      setPlaybackState("PAUSED");
    } else if (playbackState === "PAUSED") {
      setPlaybackState("PLAYING");
    }
  };

  const filteredVehicles = vehiclesList.filter((v) => {
    if (!searchTerm.trim()) return true;
    const query = searchTerm.toLowerCase().trim();
    return (
      (v.vehicle_number || "").toString().toLowerCase().includes(query) ||
      (v.id || "").toString().toLowerCase().includes(query)
    );
  });

  const handleSelectVehicle = (v) => {
    const vId = v.id.toString();
    const vNum = v.vehicle_number || "";
    setSelectedVehicleId(vId);
    setSelectedVehicleNumber(vNum);
    setSearchTerm(`${vNum} (ID: ${vId})`);
    setIsDropdownOpen(false);
    setIsTracking(false);
    setPlaybackState("STOPPED");
    setRouteCoordinates([]);
    setGpsPoints([]);
    setLiveMarkerPosition(null);
    setError("");
  };

  
return (
  <div className="w-full min-h-screen min-h-dvh bg-gray-50 flex flex-col font-sans text-gray-800 overflow-x-hidden">

    <main className="flex-1 w-full min-w-0 px-3 py-3 sm:px-5 sm:py-4 lg:px-7 lg:py-6 flex flex-col gap-4 sm:gap-5 lg:gap-6 overflow-y-auto">

      {/* PAGE HEADING */}
      <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-gray-800 leading-tight">
        Live Vehicle Tracking
      </h1>

      {/* TRACKING FILTER CARD */}
      <div className="w-full min-w-0 bg-white p-3 sm:p-4 lg:p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-4 lg:gap-5 items-stretch sm:items-end">

        {/* SEARCH VEHICLE */}
        <div
          className="relative w-full sm:w-52 lg:w-60 sm:flex-none"
          ref={dropdownRef}
        >
          <label className="block text-xs sm:text-sm lg:text-sm font-semibold text-gray-700 mb-1.5">
            Search Vehicle
          </label>

          <input
            type="text"
            placeholder="--- search vehicle ---"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsDropdownOpen(true);

              if (!e.target.value.trim()) {
                setSelectedVehicleId("");
                setSelectedVehicleNumber("");
              }
            }}
            onFocus={() => setIsDropdownOpen(true)}
            className="w-full min-w-0 px-3 py-2.5 border border-gray-300 rounded-lg text-sm lg:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />

          {isDropdownOpen && (
            <ul className="absolute z-50 w-full mt-1 max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg">

              {filteredVehicles.length > 0 ? (
                filteredVehicles.map((v) => (
                  <li
                    key={v.id}
                    onClick={() => handleSelectVehicle(v)}
                    className="px-3 py-2.5 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 cursor-pointer border-b border-gray-100 last:border-0"
                  >
                    <span className="font-medium">
                      {v.vehicle_number}
                    </span>

                    <span className="text-xs text-gray-400 ml-1">
                      (ID: {v.id})
                    </span>
                  </li>
                ))
              ) : (
                <li className="px-3 py-2.5 text-sm text-gray-400">
                  No vehicle was found
                </li>
              )}

            </ul>
          )}
        </div>

        {/* FILTER RANGE */}
        <div className="flex items-center gap-2 sm:pb-1 min-h-9">
          <input
            type="checkbox"
            id="enableDates"
            checked={useDateFilter}
            onChange={(e) => setUseDateFilter(e.target.checked)}
            className="w-4 h-4 shrink-0 rounded text-blue-600 focus:ring-blue-500"
          />

          <label
            htmlFor="enableDates"
            className="text-xs sm:text-sm lg:text-sm font-semibold text-gray-700 cursor-pointer whitespace-nowrap"
          >
            Filter Range
          </label>
        </div>

        {/* DATE FILTERS */}
        {useDateFilter && (
          <>
            {/* START TIME */}
            <div className="w-full sm:flex-1 lg:flex-none lg:w-52 min-w-0">
              <label className="block text-xs sm:text-sm lg:text-sm font-semibold text-gray-700 mb-1.5">
                Start Time
              </label>

              <input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-w-0 px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* END TIME */}
            <div className="w-full sm:flex-1 lg:flex-none lg:w-52 min-w-0">
              <label className="block text-xs sm:text-sm lg:text-sm font-semibold text-gray-700 mb-1.5">
                End Time
              </label>

              <input
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-w-0 px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </>
        )}

        {/* SPEED */}
        <div className="w-full sm:w-24 lg:w-28">
          <label className="block text-xs sm:text-sm lg:text-sm font-semibold text-gray-700 mb-1.5">
            Speed
          </label>

          <select
            value={playbackSpeed}
            onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
            className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
          >
            <option value={2000}>0.5x</option>
            <option value={1000}>1.0x</option>
            <option value={500}>2.0x</option>
            <option value={200}>5.0x</option>
          </select>
        </div>

        {/* ACTION BUTTONS */}
        <div className="w-full sm:w-auto flex items-center gap-2 sm:gap-2.5">

          {/* SHOW */}
          <button
            onClick={() => {
              if (!selectedVehicleId && !selectedVehicleNumber) {
                setError("Please first select a vehicle from 'Search Vehicle'");
                return;
              }

              setIsTracking(false);
              setPlaybackState("STOPPED");
              setPlaybackIndex(0);
              setGpsPoints([]);
              setLiveMarkerPosition(null);

              fetchVehicleRouteAndLocations(
                selectedVehicleId,
                selectedVehicleNumber
              );
            }}
            disabled={loading}
            className="flex-1 sm:flex-none px-4 lg:px-5 py-2.5 min-h-10 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm transition disabled:bg-blue-300 disabled:cursor-not-allowed"
          >
            {loading ? "Loading..." : "Show"}
          </button>

          {/* PLAY / PAUSE / RESUME */}
          <button
            onClick={handlePlayPauseResumeClick}
            disabled={loading}
            className={`flex-1 sm:flex-none px-4 lg:px-5 py-2.5 min-h-10 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm transition disabled:opacity-50 ${
              playbackState === "PLAYING"
                ? "bg-yellow-600 hover:bg-yellow-700"
                : "bg-green-600 hover:bg-green-700"
            }`}
          >
            {playbackState === "PLAYING"
              ? "Pause"
              : playbackState === "PAUSED"
              ? "Resume"
              : "Play"}
          </button>

          {/* STOP */}
          <button
            onClick={() => {
              setIsTracking(false);
              setPlaybackState("STOPPED");
              setPlaybackIndex(0);
              setRouteCoordinates([]);
              setGpsPoints([]);
              setLiveMarkerPosition(null);
              setError("");
            }}
            disabled={loading}
            className="flex-1 sm:flex-none px-4 lg:px-5 py-2.5 min-h-10 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs sm:text-sm rounded-lg shadow-sm transition disabled:opacity-50"
          >
            Stop
          </button>

        </div>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="w-full bg-amber-50 text-amber-700 px-3 sm:px-4 py-3 rounded-lg border border-amber-200 text-sm break-words">
          <span>{error}</span>
        </div>
      )}

      {/* MAP CARD */}
      <div className="w-full min-w-0 flex-1 bg-white p-2.5 sm:p-3 lg:p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col">

        <div className="w-full h-[300px] min-h-[250px] sm:h-[400px] lg:h-[600px] xl:h-[700px]">

          <MapView
            locations={routeCoordinates}
            markers={playbackState !== "STOPPED" ? gpsPoints : []}
            activePoint={liveMarkerPosition}
            height="100%"
            editable={false}
          />

        </div>

      </div>

    </main>
  </div>
);
}