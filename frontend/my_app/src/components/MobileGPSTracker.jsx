
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Popup,
  useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

// =====================================
// API CONFIGURATION
// =====================================

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");

// =====================================
// GENERATE UNIQUE DEVICE ID
// =====================================

function getDeviceId() {
  let id = localStorage.getItem("mobile_gps_device_id");

  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `mobile-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2)}`;

    localStorage.setItem("mobile_gps_device_id", id);
  }

  return id;
}

// =====================================
// MAP FOLLOW COMPONENT
// =====================================

function FollowMobileLocation({ position }) {
  const map = useMap();

  useEffect(() => {
    if (!position) return;

    map.setView(
      [position.latitude, position.longitude],
      Math.max(map.getZoom(), 17),
      { animate: true }
    );
  }, [position, map]);

  return null;
}

// =====================================
// MAP RESIZE COMPONENT
// =====================================

function ResizeMobileMap() {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => clearTimeout(timer);
  }, [map]);

  return null;
}

// =====================================
// MAIN MOBILE GPS TRACKER
// =====================================

export default function MobileGPSTrackerDark({
  onLocationSaved,
}) {
  // DEVICE INFORMATION

  const [deviceId] = useState(getDeviceId);

  const [personName, setPersonName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");

  const [showDeviceId, setShowDeviceId] = useState(false);
  const [copied, setCopied] = useState(false);

  // GPS TRACKING STATES

  const [tracking, setTracking] = useState(false);
  const [sending, setSending] = useState(false);

  const [location, setLocation] = useState(null);

  const [message, setMessage] = useState(
    "Ready to start GPS tracking"
  );

  // MAP STATES

  const [showMap, setShowMap] = useState(false);

  const [gpsPoints, setGpsPoints] = useState([]);

  // REFERENCES

  const watchIdRef = useRef(null);
  const lastSentRef = useRef(0);
  const sendingRef = useRef(false);

  const callbacksRef = useRef(onLocationSaved);
  const personNameRef = useRef(personName);
  const mobileNumberRef = useRef(mobileNumber);

  // =====================================
  // UPDATE REFERENCES
  // =====================================

  useEffect(() => {
    callbacksRef.current = onLocationSaved;
  }, [onLocationSaved]);

  useEffect(() => {
    personNameRef.current = personName;
  }, [personName]);

  useEffect(() => {
    mobileNumberRef.current = mobileNumber;
  }, [mobileNumber]);

  // =====================================
  // SEND GPS LOCATION TO DJANGO API
  // =====================================

  const sendGPS = async (position) => {
    if (sendingRef.current) return;

    const now = Date.now();

    // SEND LOCATION EVERY 3 SECONDS
    if (now - lastSentRef.current < 3000) return;

    const coords = position.coords;

    // GPS ACCURACY CHECK
    if (coords.accuracy > 50) {
      setMessage(
        `GPS accuracy is low (${Math.round(
          coords.accuracy
        )} m). Waiting for a better reading.`
      );

      return;
    }

    // GPS DATA
    const gpsData = {
      device_id: deviceId,

      person_name: personNameRef.current.trim(),

      mobile_number: mobileNumberRef.current.trim(),

      latitude: Number(coords.latitude.toFixed(6)),

      longitude: Number(coords.longitude.toFixed(6)),

      speed:
        coords.speed !== null && coords.speed >= 0
          ? Number((coords.speed * 3.6).toFixed(2))
          : 0,

      accuracy: Number(coords.accuracy.toFixed(2)),

      gps_timestamp: new Date(
        position.timestamp
      ).toISOString(),
    };

    try {
      sendingRef.current = true;
      setSending(true);

      const response = await axios.post(
        `${API_BASE}/mobile-gps/`,
        gpsData,
        {
          headers: {
            "Content-Type": "application/json",
          },
          timeout: 10000,
        }
      );

      lastSentRef.current = now;

      const savedLocation =
        response.data?.location || gpsData;

      // UPDATE CURRENT LOCATION
      setLocation(gpsData);

      // SAVE GPS POINT FOR MAP
      setGpsPoints((prev) => [
        ...prev,
        {
          latitude: gpsData.latitude,
          longitude: gpsData.longitude,
          speed: gpsData.speed,
          accuracy: gpsData.accuracy,
          gps_timestamp: gpsData.gps_timestamp,
        },
      ].slice(-1000));

      setMessage(
        "GPS saved successfully"
      );

      callbacksRef.current?.(savedLocation);

    } catch (error) {
      console.error("Mobile GPS API error:", error);

      if (error.response) {
        setMessage(
          typeof error.response.data === "object"
            ? JSON.stringify(error.response.data)
            : `Server error: ${error.response.status}`
        );
      } else {
        setMessage(
          "Unable to connect to the server. Check internet and API URL."
        );
      }

    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  // =====================================
  // START GPS TRACKING
  // =====================================

  const startTracking = () => {
    if (!navigator.geolocation) {
      setMessage(
        "Your browser does not support GPS tracking."
      );
      return;
    }

    if (!window.isSecureContext) {
      setMessage(
        "Open this page using HTTPS to access GPS."
      );
      return;
    }

    if (
      tracking ||
      watchIdRef.current !== null
    ) {
      return;
    }

    setMessage("Requesting location permission...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setTracking(true);

        setMessage("GPS tracking started");

        lastSentRef.current = 0;

        // SEND INITIAL LOCATION
        sendGPS(position);

        // WATCH MOBILE GPS
        watchIdRef.current =
          navigator.geolocation.watchPosition(
            (newPosition) => {
              sendGPS(newPosition);
            },
            (error) => {
              console.error("GPS watch error:", error);

              if (
                error.code === error.PERMISSION_DENIED
              ) {
                setMessage(
                  "Location permission denied."
                );
              } else if (
                error.code === error.POSITION_UNAVAILABLE
              ) {
                setMessage(
                  "GPS position is unavailable."
                );
              } else {
                setMessage(
                  "GPS request timed out."
                );
              }
            },
            {
              enableHighAccuracy: true,
              maximumAge: 0,
              timeout: 20000,
            }
          );
      },
      (error) => {
        if (
          error.code === error.PERMISSION_DENIED
        ) {
          setMessage(
            "Please allow location permission"
          );
        } else if (
          error.code === error.POSITION_UNAVAILABLE
        ) {
          setMessage(
            "Unable to determine your location."
          );
        } else {
          setMessage(
            "GPS request timed out. Try again."
          );
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      }
    );
  };

  // =====================================
  // STOP GPS TRACKING
  // =====================================

  const stopTracking = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(
        watchIdRef.current
      );

      watchIdRef.current = null;
    }

    setTracking(false);

    setMessage(
      "GPS tracking stopped"
    );
  };

  // =====================================
  // CLEANUP
  // =====================================

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );
      }
    };
  }, []);

  // =====================================
  // COPY DEVICE ID
  // =====================================

  const copyDeviceId = async () => {
    try {
      await navigator.clipboard.writeText(deviceId);

      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 1500);

    } catch (error) {
      console.error("Copy failed:", error);
    }
  };

  // =====================================
  // MAIN JSX
  // =====================================

  return (
    <div className="mx-auto max-w-md border border-gray-200 bg-white p-1 shadow-sm sm:p-3">

      {/* =====================================
          HEADER
      ===================================== */}

      <div className="mb-4 flex items-start justify-between gap-2">

        <div>
          <h2 className="text-lg font-bold leading-tight text-gray-900 sm:text-xl">
            Mobile GPS Tracking
          </h2>

          <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">
            Independent phone location tracking
          </p>
        </div>
      </div>

      {/* =====================================
          DEVICE ID
      ===================================== */}

      <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5">

        <div className="flex items-center justify-between">

          <span className="text-xs font-medium text-blue-800">
            Device Tracking ID
          </span>

          <button
            type="button"
            onClick={() =>
              setShowDeviceId((prev) => !prev)
            }
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            {showDeviceId ? "Hide ID" : "Show ID"}
          </button>

        </div>

        {showDeviceId ? (

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-blue-200/60 pt-2">

            <p className="break-all font-mono text-xs font-semibold text-blue-950">
              {deviceId}
            </p>

            <button
              type="button"
              onClick={copyDeviceId}
              className="shrink-0 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              {copied ? "Copied!" : "Copy"}
            </button>

          </div>

        ) : (

          <p className="mt-0.5 font-mono text-xs tracking-widest text-blue-900/60">
            {deviceId.slice(0, 4)}****-****{deviceId.slice(-4)}
          </p>

        )}

      </div>

      {/* =====================================
          PERSON INFORMATION
      ===================================== */}

      <div className="mb-4 space-y-3">

        <div>

          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-600">
            Person name (optional)
          </label>

          <input
            type="text"
            value={personName}
            onChange={(e) =>
              setPersonName(e.target.value)
            }
            disabled={tracking}
            placeholder="Enter your name"
            className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-base text-gray-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-500/20 disabled:bg-gray-100 sm:text-sm"
          />

        </div>

        <div>

          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-600">
            Mobile number (optional)
          </label>

          <input
            type="tel"
            inputMode="tel"
            value={mobileNumber}
            onChange={(e) =>
              setMobileNumber(e.target.value)
            }
            disabled={tracking}
            placeholder="Enter mobile number"
            className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-base text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-gray-100 sm:text-sm"
          />

        </div>

      </div>

      {/* =====================================
          STATUS
      ===================================== */}

      <div className="mb-4 rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-3">

        <div className="flex items-center justify-between gap-2">

          <p className="text-xs font-medium text-gray-700 sm:text-sm">
            {message}
          </p>

          {sending && (
            <span className="shrink-0 animate-pulse rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              Syncing...
            </span>
          )}

        </div>

      </div>

      {/* =====================================
          LIVE GPS TELEMETRY
      ===================================== */}

      {location && (

        <div className="mb-3 grid grid-cols-4 gap-3 sm:gap-3">

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">

            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
              Latitude
            </p>

            <p className="mt-1 font-mono text-sm font-bold text-gray-900">
              {location.latitude.toFixed(6)}
            </p>

          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">

            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
              Longitude
            </p>

            <p className="mt-1 font-mono text-sm font-bold text-gray-900">
              {location.longitude.toFixed(6)}
            </p>

          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">

            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
              Speed
            </p>

            <p className="mt-1 text-sm font-bold text-gray-900">
              {location.speed.toFixed(2)} km/h
            </p>

          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">

            <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
              Accuracy
            </p>

            <p className="mt-1 text-sm font-bold text-gray-900">
              ±{location.accuracy.toFixed(1)} m
            </p>

          </div>

        </div>

      )}

      {/* =====================================
          VIEW MAP BUTTON
      ===================================== */}

      <div className="mb-1">

        <div className="flex flex-row gap-1 sm:flex-column sm:gap-3">

        <button
          type="button"
          onClick={() =>
            setShowMap((prev) => !prev)
          }
          className="flex w-29 items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-bold text-white shadow-sm transition hover:bg-blue-300 active:scale-[0.99]"
        >
          <span>
            {showMap ? "✕" : ""}
          </span>

          {showMap ? "Hide Map" : "Show Map"}
        </button>

          <button
            type="button"
            onClick={startTracking}
            disabled={tracking}
            className="w-20 rounded-xl bg-green-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500"
          >
            {tracking ? "Active" : "Start"}
          </button>

          <button
            type="button"
            onClick={stopTracking}
            disabled={!tracking}
            className="w-20 rounded-xl bg-red-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500"
          >
            Stop
          </button>

        </div>



        {/* =====================================
            MAP DISPLAY
        ===================================== */}

        {showMap && (

          <div className="mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

            {/* MAP HEADER */}

            <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-2 py-1.5 sm:px-3 sm:py-2">

              <div>
                <h3 className="text-sm font-bold text-gray-800">
                  Mobile GPS Location
                </h3>

                <p className="text-xs text-gray-400">
                  Recorded GPS route
                </p>
              </div>

              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide ${
                  tracking
                    ? "bg-green-100 text-green-700"
                    : "bg-red-100 text-red-600"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${
                    tracking
                      ? "animate-pulse bg-green-600"
                      : "bg-red-400"
                  }`}
                />
                {tracking ? "LIVE" : "STOPPED"}
              </span>
              <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700">
                {gpsPoints.length} Points
              </span>

            </div>

            {/* LEAFLET MAP */}

            <div className="relative h-[450px] w-full sm:h-[650px]">

              <MapContainer
                center={
                  location
                    ? [
                        location.latitude,
                        location.longitude,
                      ]
                    : [18.5204, 73.8567]
                }
                zoom={17}
                minZoom={1}
                maxZoom={19}
                scrollWheelZoom={true}
                className="h-full w-full"
                style={{
                  width: "100%",
                  height: "100%",
                }}
              >

                {/* OPEN STREET MAP BACKGROUND */}

                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  maxZoom={19}
                  maxNativeZoom={19}
                />

                {/* MAP RESIZE */}

                <ResizeMobileMap />

                {/* AUTO FOLLOW CURRENT LOCATION */}

                <FollowMobileLocation
                  position={location}
                />

                {/* BLUE ROUTE LINE */}

                {gpsPoints.length > 1 && (

                  <Polyline
                    positions={gpsPoints.map((point) => [
                      point.latitude,
                      point.longitude,
                    ])}
                    pathOptions={{
                      color: "#2563eb",
                      weight: 4,
                      opacity: 0.85,
                    }}
                  />

                )}

                {/* BLUE GPS LOCATION DOTS */}

                {gpsPoints.map((point, index) => (

                  <CircleMarker
                    key={`${index}-${point.gps_timestamp}`}
                    center={[
                      point.latitude,
                      point.longitude,
                    ]}
                    radius={5}
                    pathOptions={{
                      color: "#ffffff",
                      weight: 2,
                      fillColor: "#2563eb",
                      fillOpacity: 1,
                    }}
                  >

                    <Popup>

                      <div className="space-y-1 text-xs">

                        <p>
                          <strong>GPS Point:</strong>{" "}
                          {index + 1}
                        </p>

                        <p>
                          <strong>Latitude:</strong>{" "}
                          {point.latitude.toFixed(6)}
                        </p>

                        <p>
                          <strong>Longitude:</strong>{" "}
                          {point.longitude.toFixed(6)}
                        </p>

                        <p>
                          <strong>Speed:</strong>{" "}
                          {point.speed} km/h
                        </p>

                        <p>
                          <strong>Accuracy:</strong>{" "}
                          ±{point.accuracy} m
                        </p>

                        <p>
                          <strong>Time:</strong>{" "}
                          {new Date(
                            point.gps_timestamp
                          ).toLocaleString()}
                        </p>

                      </div>

                    </Popup>

                  </CircleMarker>

                ))}

                {/* CURRENT LOCATION RED MARKER */}

                {location && (

                  <CircleMarker
                    center={[
                      location.latitude,
                      location.longitude,
                    ]}
                    radius={8}
                    pathOptions={{
                      color: "#ffffff",
                      weight: 3,
                      fillColor: "#ef4444",
                      fillOpacity: 1,
                    }}
                  >

                    <Popup>

                      <div className="space-y-1 text-xs">

                        <p className="font-bold text-red-600">
                          Current Mobile Location
                        </p>

                        <p>
                          Latitude:{" "}
                          {location.latitude.toFixed(6)}
                        </p>

                        <p>
                          Longitude:{" "}
                          {location.longitude.toFixed(6)}
                        </p>

                        <p>
                          Speed: {location.speed} km/h
                        </p>

                      </div>

                    </Popup>

                  </CircleMarker>

                )}

              </MapContainer>

            </div>

            {/* MAP LEGEND */}

            <div className="flex flex-wrap items-center gap-4 border-t border-gray-200 px-3 py-3 text-xs">

              <div className="flex items-center gap-1.5">

                <span className="h-3 w-3 rounded-full border-2 border-white bg-blue-600 shadow" />

                <span className="text-gray-600">
                  GPS Points
                </span>

              </div>

              <div className="flex items-center gap-1.5">

                <span className="h-3 w-3 rounded-full border-2 border-white bg-red-500 shadow" />

                <span className="text-gray-600">
                  Current Location
                </span>

              </div>

              <div className="flex items-center gap-1.5">

                <span className="h-1 w-5 rounded bg-blue-600" />

                <span className="text-gray-600">
                  Travel Route
                </span>

              </div>

            </div>

          </div>

        )}

      </div>

      {/* FOOTER */}

      <p className="mt-3.5 text-center text-[11px] text-gray-400">
        Keep this screen open and active while tracking.
      </p>

    </div>
  );
}
