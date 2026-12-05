
import React, { useState } from "react";
import { NavLink } from "react-router-dom";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const linkClasses = ({ isActive }) =>
    `px-3 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
      isActive
        ? "bg-blue-600 text-white"
        : "text-gray-300 hover:text-white hover:bg-slate-800"
    }`;

  return (
    <nav className="w-full bg-slate-900 text-white shadow-md sticky top-0 z-50">

      <div className="w-full px-3 sm:px-5 lg:px-6">

        <div className="min-h-[60px] flex items-center justify-between">

          {/* LOGO */}
          <NavLink
            to="/dashboard"
            onClick={closeMenu}
            className="bg-blue-600 px-3 py-2 rounded-md font-bold text-sm hover:bg-blue-700 transition whitespace-nowrap"
          >
            Fleet App
          </NavLink>

          {/* MOBILE MENU BUTTON */}
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-md text-white text-xl hover:bg-slate-700"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? "✕" : "☰"}
          </button>

          {/* NAVIGATION LINKS */}
          <div
            className={`${
              menuOpen ? "flex" : "hidden"
            } absolute top-full left-0 w-full bg-slate-900 border-t border-slate-700
            flex-col gap-2 p-3
            lg:static lg:flex lg:flex-row lg:items-center lg:justify-end
            lg:w-auto lg:border-0 lg:p-0 lg:gap-1`}
          >
            <NavLink
              to="/dashboard"
              className={linkClasses}
              onClick={closeMenu}
            >
              Dashboard
            </NavLink>

            <NavLink
              to="/live"
              className={linkClasses}
              onClick={closeMenu}
            >
              Live Tracking
            </NavLink>

            <NavLink
              to="/mobile-gps"
              className={linkClasses}
              onClick={closeMenu}
            >
              Mobile GPS
            </NavLink>    

            <NavLink
              to="/mobile-gps-map"
              className={linkClasses}
              onClick={closeMenu}
            >
              Mobile GPS Map
            </NavLink>

            <NavLink
              to="/history"
              className={linkClasses}
              onClick={closeMenu}
            >
              History Playback
            </NavLink>

            <NavLink
              to="/vehicledetails"
              className={linkClasses}
              onClick={closeMenu}
            >
              Vehicle Details
            </NavLink>

            <NavLink
              to="/assign-route"
              className={linkClasses}
              onClick={closeMenu}
            >
              Assign Route
            </NavLink>
          </div>

        </div>
      </div>
    </nav>
  );
}
