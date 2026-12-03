import React from "react";
import { NavLink } from "react-router-dom";

export default function Navbar() {
  const linkClasses = ({ isActive }) =>
    `px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? "bg-blue-600 text-white font-semibold"
        : "text-gray-300 hover:text-white hover:bg-gray-800"
    }`;

  
  return (
    <nav className="w-full bg-slate-900 text-white shadow-md">
      <div className="w-full px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">

        {/* Logo */}
        <div className="flex items-center justify-between">
          <div className="bg-blue-600 px-3 py-2 rounded-md font-bold text-sm sm:text-base lg:text-lg whitespace-nowrap">
            My Fleet App
          </div>
        </div>

        {/* Navigation Links */}
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap scrollbar-hide sm:mt-0 sm:justify-end sm:gap-2 sm:-mt-9">

          <NavLink
            to="/dashboard"
            className={`${linkClasses} shrink-0 px-2.5 py-2 text-xs sm:px-3 sm:text-sm`}
          >
            Dashboard
          </NavLink>

          <NavLink
            to="/live"
            className={`${linkClasses} shrink-0 px-2.5 py-2 text-xs sm:px-3 sm:text-sm`}
          >
            Live Tracking
          </NavLink>

          <NavLink
            to="/history"
            className={`${linkClasses} shrink-0 px-2.5 py-2 text-xs sm:px-3 sm:text-sm`}
          >
            History Playback
          </NavLink>

          <NavLink
            to="/vehicledetails"
            className={`${linkClasses} shrink-0 px-2.5 py-2 text-xs sm:px-3 sm:text-sm`}
          >
            Vehicle Details
          </NavLink>

          <NavLink
            to="/assign-route"
            className={`${linkClasses} shrink-0 px-2.5 py-2 text-xs sm:px-3 sm:text-sm`}
          >
            Assign Route
          </NavLink>

        </div>
      </div>
    </nav>
  );
}