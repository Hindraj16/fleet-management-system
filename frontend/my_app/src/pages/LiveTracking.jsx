import React, { useEffect, useState, useCallback, useRef } from "react";
import { getVehicles, getGPSLocations, getAssignedRouteByVehicle } from "../api/fleetApi";
import MapView from "../components/MapView";
import "./Map.css";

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
      items.forEach((seg) => {
        if (Array.isArray(seg)) {
          seg.forEach((pt) => {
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

        // 1. Assigned Route Fetch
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

        // 2. GPS Locations Fetch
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
    <>
      <div className="lt-container">
        {/* FULL-SCREEN MAP BACKGROUND */}
        <div className="lt-map-bg">
          <MapView
            locations={routeCoordinates}
            markers={playbackState !== "STOPPED" ? gpsPoints : []}
            activePoint={liveMarkerPosition}
            height="100%"
            editable={false}
          />
        </div>

        {/* FLOATING CONTROLS OVERLAY */}
        <main className="lt-overlay">
          {/* PAGE HEADING */}
          <h1 className="lt-title">Live Vehicle Tracking</h1>

          {/* TRACKING FILTER CARD */}
          <div className="lt-card">
            <div className="lt-filter-grid">
              {/* SEARCH VEHICLE */}
              <div className="lt-form-group lt-form-group-search" ref={dropdownRef}>
                <label className="lt-label">Search Vehicle</label>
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
                  className="lt-input"
                />

                {isDropdownOpen && (
                  <ul className="lt-dropdown">
                    {filteredVehicles.length > 0 ? (
                      filteredVehicles.map((v) => (
                        <li
                          key={v.id}
                          onClick={() => handleSelectVehicle(v)}
                          className="lt-dropdown-item"
                        >
                          <span>
                            <strong>{v.vehicle_number}</strong>
                            <span style={{ fontSize: "0.75rem", color: "#64748b", marginLeft: "4px" }}>
                              (ID: {v.id})
                            </span>
                          </span>
                        </li>
                      ))
                    ) : (
                      <li className="lt-dropdown-item" style={{ color: "#94a3b8", cursor: "default" }}>
                        No vehicle found
                      </li>
                    )}
                  </ul>
                )}
              </div>

              {/* FILTER RANGE CHECKBOX */}
              <div className="lt-form-group" style={{ width: "auto" }}>
                <label className="lt-checkbox-container">
                  <input
                    type="checkbox"
                    id="enableDates"
                    checked={useDateFilter}
                    onChange={(e) => setUseDateFilter(e.target.checked)}
                    className="lt-checkbox"
                  />
                  <span className="lt-label" style={{ margin: 0 }}>Filter Range</span>
                </label>
              </div>

              {/* DATE FILTERS */}
              {useDateFilter && (
                <>
                  <div className="lt-form-group lt-form-group-date">
                    <label className="lt-label">Start Time</label>
                    <input
                      type="datetime-local"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="lt-input"
                    />
                  </div>

                  <div className="lt-form-group lt-form-group-date">
                    <label className="lt-label">End Time</label>
                    <input
                      type="datetime-local"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="lt-input"
                    />
                  </div>
                </>
              )}

              {/* SPEED */}
              <div className="lt-form-group lt-form-group-speed">
                <label className="lt-label">Speed</label>
                <select
                  value={playbackSpeed}
                  onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                  className="lt-select"
                >
                  <option value={2000}>0.5x</option>
                  <option value={1000}>1.0x</option>
                  <option value={500}>2.0x</option>
                  <option value={200}>5.0x</option>
                </select>
              </div>

              {/* ACTION BUTTONS */}
              <div className="lt-button-group">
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
                    fetchVehicleRouteAndLocations(selectedVehicleId, selectedVehicleNumber);
                  }}
                  disabled={loading}
                  className="lt-btn lt-btn-show"
                >
                  <svg className="lt-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <span>{loading ? "Loading..." : "Show"}</span>
                </button>

                {/* PLAY / PAUSE / RESUME */}
                <button
                  onClick={handlePlayPauseResumeClick}
                  disabled={loading}
                  className={`lt-btn ${playbackState === "PLAYING" ? "lt-btn-pause" : "lt-btn-play"}`}
                >
                  {playbackState === "PLAYING" ? (
                    <>
                      <svg className="lt-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <svg className="lt-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>{playbackState === "PAUSED" ? "Resume" : "Play"}</span>
                    </>
                  )}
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
                  className="lt-btn lt-btn-stop"
                >
                  <svg className="lt-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                  </svg>
                  <span>Stop</span>
                </button>
              </div>
            </div>
          </div>

          {/* ERROR MESSAGE */}
          {error && (
            <div className="lt-error-banner">
              <span>{error}</span>
            </div>
          )}
        </main>
      </div>
    </>
  );
}