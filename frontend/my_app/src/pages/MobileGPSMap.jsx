
import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");

const mobileIcon = new L.DivIcon({
  className: "",
  html: `
    <div style="
      width:38px;
      height:38px;
      border-radius:50%;
      background:#2563eb;
      border:3px solid white;
      box-shadow:0 2px 8px #555;
      display:flex;
      align-items:center;
      justify-content:center;
      color:white;
      font-size:20px;
    ">📱</div>
  `,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

export default function MobileGPSMap() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDevices = async () => {
    try {
      const response = await axios.get(
        `${API_BASE}/mobile-gps/latest/`,
        { timeout: 10000 }
      );

      console.log("Mobile GPS API:", response.data);

      // IMPORTANT: Extract the devices array from API response
      const deviceList = Array.isArray(response.data?.devices)
        ? response.data.devices
        : [];

      setDevices(deviceList);
      setError("");

    } catch (err) {
      console.error("Mobile GPS map error:", err);

      setError(
        err.response?.data?.error ||
        "Unable to load mobile GPS locations."
      );

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();

    const interval = setInterval(loadDevices, 5000);

    return () => clearInterval(interval);
  }, []);

  // Use the first device for initial map center
  const firstDevice = devices.find(
    (device) =>
      Number.isFinite(Number(device.latitude)) &&
      Number.isFinite(Number(device.longitude))
  );

  const mapCenter = firstDevice
    ? [
        Number(firstDevice.latitude),
        Number(firstDevice.longitude),
      ]
    : [18.5204, 73.8567];

  // Only display devices with valid coordinates
  const validDevices = devices.filter((device) => {
    const lat = Number(device.latitude);
    const lng = Number(device.longitude);

    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  });

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 p-4">

      {/* HEADER */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Mobile GPS Live Map
          </h1>

          <p className="text-sm text-gray-500">
            Independent phone tracking
          </p>
        </div>

        <div className="rounded-lg bg-blue-100 px-4 py-2">
          <span className="font-semibold text-blue-800">
            {validDevices.length} Connected Devices
          </span>
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="mb-3 rounded-lg bg-red-100 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* DEVICE CARDS */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">

        {validDevices.map((device) => (
          <div
            key={device.device_id}
            className="rounded-lg border bg-white p-3 shadow-sm"
          >
            <p className="font-bold text-gray-800">
              {device.person_name || "Anonymous phone"}
            </p>

            <p className="break-all text-xs text-gray-500">
              Device: {device.device_id}
            </p>

            {device.mobile_number && (
              <p className="text-sm text-gray-600">
                Mobile: {device.mobile_number}
              </p>
            )}

            <p className="mt-2 text-sm text-gray-700">
              Speed: {Number(device.speed || 0).toFixed(2)} km/h
            </p>

            <p className="text-xs text-gray-500">
              GPS: {Number(device.latitude).toFixed(6)},{" "}
              {Number(device.longitude).toFixed(6)}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              {device.gps_timestamp
                ? new Date(device.gps_timestamp).toLocaleString()
                : "Timestamp unavailable"}
            </p>
          </div>
        ))}

        {!loading && validDevices.length === 0 && !error && (
          <p className="rounded-lg bg-white p-4 text-sm text-gray-500">
            No mobile GPS locations found. Start tracking from a phone first.
          </p>
        )}
      </div>

      {/* LIVE MAP */}
      <div className="min-h-[700px] flex-1 overflow-hidden rounded-xl border bg-white shadow-sm">

        <MapContainer
          center={mapCenter}
          zoom={12}
          scrollWheelZoom
          className="h-full min-h-[700px] w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {validDevices.map((device) => (
            <Marker
              key={device.device_id}
              position={[
                Number(device.latitude),
                Number(device.longitude),
              ]}
              icon={mobileIcon}
            >
              <Popup>
                <div className="min-w-[180px]">
                  <strong>
                    {device.person_name || "Anonymous phone"}
                  </strong>

                  <p className="text-xs">
                    {device.mobile_number || "No mobile number"}
                  </p>

                  <p className="text-xs">
                    Device: {device.device_id}
                  </p>

                  <p>
                    Speed: {Number(device.speed || 0).toFixed(2)} km/h
                  </p>

                  <p className="text-xs">
                    Accuracy: {device.accuracy ?? "N/A"} m
                  </p>

                  <p className="text-xs">
                    {device.gps_timestamp
                      ? new Date(device.gps_timestamp).toLocaleString()
                      : "Timestamp unavailable"}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}

        </MapContainer>
      </div>

      {loading && (
        <p className="mt-2 text-sm text-gray-500">
          Loading mobile GPS locations...
        </p>
      )}

    </div>
  );
}
