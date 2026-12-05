
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");

function getDeviceId() {
  let id = localStorage.getItem("mobile_gps_device_id");

  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `mobile-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    localStorage.setItem("mobile_gps_device_id", id);
  }

  return id;
}

export default function MobileGPSTracker({
  onLocationSaved,
}) {
  const [deviceId] = useState(getDeviceId);
  const [personName, setPersonName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");

  const [tracking, setTracking] = useState(false);
  const [sending, setSending] = useState(false);
  const [location, setLocation] = useState(null);
  const [message, setMessage] = useState(
    "Ready to start mobile GPS tracking"
  );

  const watchIdRef = useRef(null);
  const lastSentRef = useRef(0);
  const sendingRef = useRef(false);
  const callbacksRef = useRef(onLocationSaved);

  useEffect(() => {
    callbacksRef.current = onLocationSaved;
  }, [onLocationSaved]);

  const sendGPS = async (position) => {
    if (sendingRef.current) return;

    const now = Date.now();

    if (now - lastSentRef.current < 3000) return;

    const coords = position.coords;

    if (coords.accuracy > 50) {
      setMessage(
        `GPS accuracy is low (${Math.round(coords.accuracy)} m). Waiting for a better reading.`
      );
      return;
    }

    const gpsData = {
      device_id: deviceId,
      person_name: personName.trim(),
      mobile_number: mobileNumber.trim(),
      latitude: Number(coords.latitude.toFixed(6)),
      longitude: Number(coords.longitude.toFixed(6)),
      speed:
        coords.speed !== null && coords.speed >= 0
          ? Number((coords.speed * 3.6).toFixed(2))
          : 0,
      accuracy: Number(coords.accuracy.toFixed(2)),
      gps_timestamp: new Date(position.timestamp).toISOString(),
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

      setLocation(gpsData);
      setMessage("Mobile GPS location saved successfully");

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

  const startTracking = () => {
    if (!navigator.geolocation) {
      setMessage("Your browser does not support GPS tracking.");
      return;
    }

    if (!window.isSecureContext) {
      setMessage("Open this page using HTTPS to access mobile GPS.");
      return;
    }

    if (tracking || watchIdRef.current !== null) return;

    setMessage("Requesting location permission...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setTracking(true);
        setMessage("Mobile GPS tracking started");

        lastSentRef.current = 0;
        sendGPS(position);

        watchIdRef.current =
          navigator.geolocation.watchPosition(
            (newPosition) => {
              sendGPS(newPosition);
            },
            (error) => {
              console.error("GPS watch error:", error);

              if (error.code === error.PERMISSION_DENIED) {
                setMessage("Location permission denied.");
              } else if (
                error.code === error.POSITION_UNAVAILABLE
              ) {
                setMessage("GPS position is unavailable.");
              } else {
                setMessage("GPS request timed out.");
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
        if (error.code === error.PERMISSION_DENIED) {
          setMessage("Please allow location permission in your browser.");
        } else if (
          error.code === error.POSITION_UNAVAILABLE
        ) {
          setMessage("Unable to determine your mobile location.");
        } else {
          setMessage("GPS request timed out. Try again.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      }
    );
  };

  const stopTracking = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setTracking(false);
    setMessage("Mobile GPS tracking stopped");
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );
      }
    };
  }, []);

  return (
    <div className="w-full rounded-xl border border-gray-200 bg-white p-5 shadow-sm">

      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-800">
            Mobile GPS Tracking
          </h2>
          <p className="text-sm text-gray-500">
            Independent phone location tracking
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            tracking
              ? "bg-green-100 text-green-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {tracking ? "LIVE" : "STOPPED"}
        </span>
      </div>

      <div className="mb-4 rounded-lg bg-blue-50 p-3">
        <p className="text-xs text-blue-600">
          Your unique device tracking ID
        </p>
        <p className="break-all text-sm font-semibold text-blue-900">
          {deviceId}
        </p>
      </div>

      <div className="mb-4 grid gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Person name (optional)
          </label>
          <input
            type="text"
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            disabled={tracking}
            placeholder="Enter your name"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-gray-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Mobile number (optional)
          </label>
          <input
            type="tel"
            value={mobileNumber}
            onChange={(e) => setMobileNumber(e.target.value)}
            disabled={tracking}
            placeholder="Enter mobile number"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 disabled:bg-gray-100"
          />
        </div>
      </div>

      <div className="mb-4 rounded-lg bg-gray-50 p-3">
        <p className="text-sm font-medium text-gray-700">
          {message}
        </p>

        {sending && (
          <p className="mt-1 text-xs text-blue-600">
            Uploading GPS location...
          </p>
        )}
      </div>

      {location && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-gray-500">Latitude</p>
            <p className="break-all font-semibold">
              {location.latitude.toFixed(6)}
            </p>
          </div>

          <div className="rounded-lg border p-3">
            <p className="text-xs text-gray-500">Longitude</p>
            <p className="break-all font-semibold">
              {location.longitude.toFixed(6)}
            </p>
          </div>

          <div className="rounded-lg border p-3">
            <p className="text-xs text-gray-500">Speed</p>
            <p className="font-semibold">
              {location.speed.toFixed(2)} km/h
            </p>
          </div>

          <div className="rounded-lg border p-3">
            <p className="text-xs text-gray-500">Accuracy</p>
            <p className="font-semibold">
              {location.accuracy.toFixed(2)} m
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={startTracking}
          disabled={tracking}
          className="flex-1 rounded-lg bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-700 disabled:bg-gray-400"
        >
          Start Tracking
        </button>

        <button
          type="button"
          onClick={stopTracking}
          disabled={!tracking}
          className="flex-1 rounded-lg bg-red-600 px-4 py-3 font-semibold text-white hover:bg-red-700 disabled:bg-gray-400"
        >
          Stop Tracking
        </button>
      </div>

      <p className="mt-3 text-center text-xs text-gray-400">
        Keep this page open while tracking is active.
      </p>
    </div>
  );
}
