  import axios from "axios";
  
  // Base API Endpoint configured to point to Django REST Framework backend
<<<<<<< HEAD
  // const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";
=======
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
  // const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

  // const apiClient = axios.create({
  //   baseURL: API_BASE_URL,
  //   headers: {
  //     "Content-Type": "application/json",
  //   },
  // });
  
  const headers = {
    "Content-Type": "application/json",
  };

  // Include ngrok bypass header when pointing to an ngrok tunnel
  if (API_BASE_URL.includes("ngrok")) {
    headers["ngrok-skip-browser-warning"] = "true";
  }
>>>>>>> 48461a68a9e39b0e6b5912bb5aa8e49abc7acd7e

  const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers,
  });
  // const headers = {
  //   "Content-Type": "application/json",
  // };

  // // Include ngrok bypass header when pointing to an ngrok tunnel
  // if (API_BASE_URL.includes("ngrok")) {
  //   headers["ngrok-skip-browser-warning"] = "true";
  // }

  // const apiClient = axios.create({
  //   baseURL: API_BASE_URL,
  //   headers,
  // });

  export const getVehicles = async () => {
    try {
      const response = await apiClient.get("/vehicles/");
      return response.data;
    } catch (error) {
      console.error("Error fetching vehicles list:", error);
      throw error;
    }
  };


  export const getVehicleById = async (vehicleId) => {
    try {
      const response = await apiClient.get(`/vehicles/${vehicleId}/`);
      return response.data;
    } catch (error) {
      console.error(`Error fetching vehicle ${vehicleId}:`, error);
      throw error;
    }
  };


  export const createVehicle = async (vehicleData) => {
    try {
      const response = await apiClient.post("/vehicles/", vehicleData);
      return response.data;
    } catch (error) {
      console.error("Error creating vehicle:", error);
      throw error;
    }
  };


  export const updateVehicle = async (vehicleId, vehicleData) => {
    try {
      const response = await apiClient.patch(`/vehicles/${vehicleId}/`, vehicleData);
      return response.data;
    } catch (error) {
      console.error(`Error updating vehicle ${vehicleId}:`, error);
      throw error;
    }
  };


  export const deleteVehicle = async (vehicleId) => {
    try {
      const response = await apiClient.delete(`/vehicles/${vehicleId}/`);
      return response.data;
    } catch (error) {
      console.error(`Error deleting vehicle ${vehicleId}:`, error);
      throw error;
    }
  };


  export const getGPSLocations = async (vehicleId, startDate, endDate) => {
    try {
      const params = {};
      if (vehicleId) params.vehicle = vehicleId;
      if (startDate) params.start_time = startDate;
      if (endDate) params.end_time = endDate;

      const response = await apiClient.get("/gps-locations/", { params });
      return response.data;
    } catch (error) {
      console.error("Error fetching GPS location telemetry:", error);
      throw error;
    }
  };


  export const getLatestGPSLocations = async () => {
    try {
      const response = await apiClient.get("/gps-locations/latest/");
      return response.data;
    } catch (error) {
      console.error("Error fetching latest GPS locations:", error);
      throw error;
    }
  };


  export const postGPSLocation = async (locationPayload) => {
    try {
      const response = await apiClient.post("/gps-locations/", locationPayload);
      return response.data;
    } catch (error) {
      console.error("Error posting GPS location ping:", error);
      throw error;
    }
  };

  export async function getLiveVehicleStatus(vehicleIdentifier) {
    try {
      const response = await axios.get(`${API_BASE_URL}/gps-locations/live-status/${vehicleIdentifier}/`);
      return response.data;
    } catch (error) {
      console.error(`Error fetching live status for vehicle ${vehicleIdentifier}:`, error);
      throw error;
    }
  }


  export const resolveVehicleId = async (vehicleInput) => {
    if (!vehicleInput) return null;

    const cleanInput = vehicleInput.toString().trim();
    const digitsOnly = cleanInput.replace(/\D/g, "");
    const numericId = digitsOnly ? parseInt(digitsOnly, 10) : null;

    try {
      const response = await apiClient.get("/vehicles/");
      const vehicles = Array.isArray(response.data) ? response.data : response.data.results || [];

      const match = vehicles.find(
        (v) =>
          v.id === numericId ||
          v.vehicle_number?.toString().toLowerCase() === cleanInput.toLowerCase() ||
          v.name?.toString().toLowerCase() === cleanInput.toLowerCase() ||
          v.device_id?.toString().toLowerCase() === cleanInput.toLowerCase()
      );

      if (match) {
        return match.id;
      }

      // 3. Create vehicle with required fields
      const newVehiclePayload = {
        vehicle_number: cleanInput,
        name: cleanInput,
        device_id: `DEV-${cleanInput.replace(/\s+/g, "_")}`,
      };

      const newVehicleResponse = await apiClient.post("/vehicles/", newVehiclePayload);
      return newVehicleResponse.data.id;
    } catch (err) {
      console.error("Failed to resolve or create vehicle record:", err.response?.data || err);
      throw err;
    }
  };


  export const uploadKmlFile = async (routeName, file, coordinatesPayload = []) => {
    try {
      const formData = new FormData();
      const fallbackName = file?.name ? file.name.replace(/\.[^/.]+$/, "") : "Unnamed Route";
      formData.append("route_name", routeName || fallbackName);
      if (file) {
        formData.append("file", file);
      }
      if (Array.isArray(coordinatesPayload) && coordinatesPayload.length > 0) {
        formData.append("coordinates", JSON.stringify(coordinatesPayload));
      }
      const response = await apiClient.post("/upload-route/", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      return response.data;
    } catch (error) {
      console.error("Error saving KML file to database:", error.response?.data || error);
      throw error;
    }
  };

export const saveRouteDetails = async (payload) => {
  try {
    const response = await apiClient.post("/upload-route/", payload, {
      headers: {
        "Content-Type": "application/json",
      },
    });
    return response.data;
  } catch (error) {
    console.error("Error saving route details:", error.response?.data || error);
    throw error;
  }
};


  export const getRouteById = async (routeId) => {
    try {
      const response = await apiClient.get(`/upload-route/${routeId}/`);
      return response.data;
    } catch (error) {
      console.error(`Error fetching route ID ${routeId}:`, error);
      throw error;
    }
  };


  export const getRouteByName = async (routeName) => {
    try {
      const response = await apiClient.get(`/upload-route/?route_name=${encodeURIComponent(routeName)}`);
      if (Array.isArray(response.data)) {
        return response.data[0] || null;
      }
      return response.data;
    } catch (error) {
      console.error(`Error fetching route by name ${routeName}:`, error);
      throw error;
    }
  };


  export const getRoutesList = async () => {
    try {
      const response = await apiClient.get("/upload-route/");
      return response.data;
    } catch (error) {
      console.error("Error fetching routes list:", error);
      throw error;
    }
  };

  export const createOrAssignRoute = async (payload) => {
    try {
      const response = await apiClient.post("/assign-route/", payload);
      return response.data;
    } catch (error) {
      console.error("Error assigning route:", error.response?.data || error);
      throw error;
    }
  };

  export const assignRouteToVehicle = async (payloadOrVehicleId, routeId) => {
    try {
      // Standardize payload object
      let payload = {};
      if (typeof payloadOrVehicleId === "object" && payloadOrVehicleId !== null) {
        payload = payloadOrVehicleId;
      } else {
        payload = {
          vehicle: payloadOrVehicleId,
          route: routeId,
        };
      }

      // Validate before making API requests
      if (!payload.vehicle || !payload.route) {
        throw new Error(
          `Payload missing required fields. Provided: vehicle=${payload.vehicle}, route=${payload.route}`
        );
      }

      const vehicleId = payload.vehicle;

      const existingRoutesResponse = await apiClient.get("/assigned-routes/", {
        params: { vehicle: vehicleId },
      });

      const existingRoutes = existingRoutesResponse.data;

      // 2. If a route already exists for this vehicle, update it (PUT)
      if (Array.isArray(existingRoutes) && existingRoutes.length > 0) {
        const existingRouteId = existingRoutes[0].id;
        const updateResponse = await apiClient.put(
          `/assigned-routes/${existingRouteId}/`,
          payload
        );
        return updateResponse.data;
      }

      const createResponse = await apiClient.post("/assigned-routes/", payload);
      return createResponse.data;
    } catch (error) {
      console.error("Error in assignRouteToVehicle:",error.response?.data || error.message);
      throw error;
    }
  };

  export const getAssignedRouteByVehicle = async (vehicleId) => {
    try {
      const response = await apiClient.get(`/assign-route/by-vehicle/${encodeURIComponent(vehicleId)}/`);
      return response.data;
    } catch (error) {
      console.error(`Error fetching assigned route for vehicle ${vehicleId}:`, error);
      throw error;
    }
  };

  export const getAllAssignedRoutes = async () => {
    try {
      const response = await apiClient.get("/assign-route/");
      return response.data;
    } catch (error) {
      console.error("Error fetching assigned routes:", error);
      throw error;
    }
  };

  export const patchAssignedRoute = async (assignmentId, payload) => {
    try {
      const response = await apiClient.patch(`/assign-route/${assignmentId}/`, payload);
      return response.data;
    } catch (error) {
      console.error("Error updating route assignment:", error.response?.data || error);
      throw error;
    }
  };

  export const updateAssignedRoute = async (routeId, payload) => {
    try {
      const response = await apiClient.put(`/upload-route/${routeId}/`, payload);
      return response.data;
    } catch (error) {
      console.error("Error updating route:", error);
      throw error;
    }
  };

  export const deleteAssignedRoute = async (routeId) => {
    try {
      const response = await apiClient.delete(`/upload-route/${routeId}/`);
      return response.data;
    } catch (error) {
      console.error(`Error deleting route ${routeId}:`, error);
      throw error;
    }
  };

  export const deleteRouteAssignment = async (assignmentId) => {
    try {
      const response = await apiClient.delete(`/assign-route/${assignmentId}/`);
      return response.data;
    } catch (error) {
      console.error("Error deleting route assignment:", error.response?.data || error);
      throw error;
    }
  };

  export const getAllRoutes = async () => {
    try {
      const response = await apiClient.get("/upload-route/");
      return response.data;
    } catch (error) {
      console.error("Error fetching all routes:", error);
      throw error;
    }
  };

  export const getRouteHistory = async () => {
    try {
      const response = await apiClient.get("/route-history/");
      return response.data;
    } catch (error) {
      console.error("Error fetching route history:", error);
      throw error;
    }
  };

  export default apiClient;



//   import axios from "axios";

// // Base API Endpoint configured to point to Django REST Framework backend
// const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

// const apiClient = axios.create({
//   baseURL: API_BASE_URL,
//   headers: {
//     "Content-Type": "application/json",
//   },
// });

// export const getVehicles = async () => {
//   try {
//     const response = await apiClient.get("/vehicles/");
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching vehicles list:", error);
//     throw error;
//   }
// };

// export const getVehicleById = async (vehicleId) => {
//   try {
//     const response = await apiClient.get(`/vehicles/${vehicleId}/`);
//     return response.data;
//   } catch (error) {
//     console.error(`Error fetching vehicle ${vehicleId}:`, error);
//     throw error;
//   }
// };

// export const createVehicle = async (vehicleData) => {
//   try {
//     const response = await apiClient.post("/vehicles/", vehicleData);
//     return response.data;
//   } catch (error) {
//     console.error("Error creating vehicle:", error);
//     throw error;
//   }
// };

// export const updateVehicle = async (vehicleId, vehicleData) => {
//   try {
//     const response = await apiClient.patch(`/vehicles/${vehicleId}/`, vehicleData);
//     return response.data;
//   } catch (error) {
//     console.error(`Error updating vehicle ${vehicleId}:`, error);
//     throw error;
//   }
// };

// export const deleteVehicle = async (vehicleId) => {
//   try {
//     const response = await apiClient.delete(`/vehicles/${vehicleId}/`);
//     return response.data;
//   } catch (error) {
//     console.error(`Error deleting vehicle ${vehicleId}:`, error);
//     throw error;
//   }
// };

// export const getGPSLocations = async (vehicleId, startDate, endDate) => {
//   try {
//     const params = {};
//     if (vehicleId) params.vehicle = vehicleId;
//     if (startDate) params.start_time = startDate;
//     if (endDate) params.end_time = endDate;

//     const response = await apiClient.get("/gps-locations/", { params });
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching GPS location telemetry:", error);
//     throw error;
//   }
// };

// export const getLatestGPSLocations = async () => {
//   try {
//     const response = await apiClient.get("/gps-locations/latest/");
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching latest GPS locations:", error);
//     throw error;
//   }
// };

// export const postGPSLocation = async (locationPayload) => {
//   try {
//     const response = await apiClient.post("/gps-locations/", locationPayload);
//     return response.data;
//   } catch (error) {
//     console.error("Error posting GPS location ping:", error);
//     throw error;
//   }
// };

// export async function getLiveVehicleStatus(vehicleIdentifier) {
//   try {
//     const response = await axios.get(`${API_BASE_URL}/gps-locations/live-status/${vehicleIdentifier}/`);
//     return response.data;
//   } catch (error) {
//     console.error(`Error fetching live status for vehicle ${vehicleIdentifier}:`, error);
//     throw error;
//   }
// }

// export const resolveVehicleId = async (vehicleInput) => {
//   if (!vehicleInput) return null;

//   const cleanInput = vehicleInput.toString().trim();
//   const digitsOnly = cleanInput.replace(/\D/g, "");
//   const numericId = digitsOnly ? parseInt(digitsOnly, 10) : null;

//   try {
//     const response = await apiClient.get("/vehicles/");
//     const vehicles = Array.isArray(response.data) ? response.data : response.data.results || [];

//     const match = vehicles.find(
//       (v) =>
//         v.id === numericId ||
//         v.vehicle_number?.toString().toLowerCase() === cleanInput.toLowerCase() ||
//         v.name?.toString().toLowerCase() === cleanInput.toLowerCase() ||
//         v.device_id?.toString().toLowerCase() === cleanInput.toLowerCase()
//     );

//     if (match) {
//       return match.id;
//     }

//     const newVehiclePayload = {
//       vehicle_number: cleanInput,
//       name: cleanInput,
//       device_id: `DEV-${cleanInput.replace(/\s+/g, "_")}`,
//     };

//     const newVehicleResponse = await apiClient.post("/vehicles/", newVehiclePayload);
//     return newVehicleResponse.data.id;
//   } catch (err) {
//     console.error("Failed to resolve or create vehicle record:", err.response?.data || err);
//     throw err;
//   }
// };

// export const uploadKmlFile = async (routeName, file, coordinatesPayload = []) => {
//   try {
//     const formData = new FormData();

//     const fallbackName = file?.name ? file.name.replace(/\.[^/.]+$/, "") : "Unnamed Route";
//     formData.append("route_name", routeName || fallbackName);

//     if (file) {
//       formData.append("file", file);
//     }

//     if (Array.isArray(coordinatesPayload) && coordinatesPayload.length > 0) {
//       formData.append("coordinates", JSON.stringify(coordinatesPayload));
//     }

//     const response = await apiClient.post("/upload-route/", formData, {
//       headers: {
//         "Content-Type": "multipart/form-data",
//       },
//     });

//     return response.data;
//   } catch (error) {
//     console.error("Error saving KML file to database:", error.response?.data || error);
//     throw error;
//   }
// };

// export const getRouteById = async (routeId) => {
//   try {
//     const response = await apiClient.get(`/upload-route/${routeId}/`);
//     return response.data;
//   } catch (error) {
//     console.error(`Error fetching route ID ${routeId}:`, error);
//     throw error;
//   }
// };

// export const getRouteByName = async (routeName) => {
//   try {
//     const response = await apiClient.get(`/upload-route/?route_name=${encodeURIComponent(routeName)}`);
//     if (Array.isArray(response.data)) {
//       return response.data[0] || null;
//     }
//     return response.data;
//   } catch (error) {
//     console.error(`Error fetching route by name ${routeName}:`, error);
//     throw error;
//   }
// };

// export const getRoutesList = async () => {
//   try {
//     const response = await apiClient.get("/upload-route/");
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching routes list:", error);
//     throw error;
//   }
// };

// export const deleteAssignedRoute = async (routeId) => {
//   try {
//     const response = await apiClient.delete(`/upload-route/${routeId}/`);
//     return response.data;
//   } catch (error) {
//     console.error(`Error deleting route ${routeId}:`, error);
//     throw error;
//   }
// };

// export const getAllRoutes = async () => {
//   try {
//     const response = await apiClient.get("/upload-route/");
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching all routes:", error);
//     throw error;
//   }
// };

// export const updateAssignedRoute = async (routeId, payload) => {
//   try {
//     const response = await apiClient.put(`/upload-route/${routeId}/`, payload);
//     return response.data;
//   } catch (error) {
//     console.error("Error updating route:", error);
//     throw error;
//   }
// };

// // ==========================================
// // 🚀 NEW ASSIGN ROUTE API ENDPOINTS (Added)
// // ==========================================

// export const getAllAssignedRoutes = async () => {
//   try {
//     const response = await apiClient.get("/assign-route/");
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching assigned routes:", error);
//     throw error;
//   }
// };

// export const getAssignedRoutesByVehicle = async (vehicleNumber) => {
//   try {
//     const response = await apiClient.get(`/assign-route/by-vehicle/${encodeURIComponent(vehicleNumber)}/`);
//     return response.data;
//   } catch (error) {
//     console.error(`Error fetching routes for vehicle ${vehicleNumber}:`, error);
//     throw error;
//   }
// };

// export const createOrAssignRoute = async (payload) => {
//   try {
//     const response = await apiClient.post("/assign-route/", payload);
//     return response.data;
//   } catch (error) {
//     console.error("Error assigning route:", error.response?.data || error);
//     throw error;
//   }
// };

// export const patchAssignedRoute = async (assignmentId, payload) => {
//   try {
//     const response = await apiClient.patch(`/assign-route/${assignmentId}/`, payload);
//     return response.data;
//   } catch (error) {
//     console.error("Error updating route assignment:", error.response?.data || error);
//     throw error;
//   }
// };

// export const deleteRouteAssignment = async (assignmentId) => {
//   try {
//     const response = await apiClient.delete(`/assign-route/${assignmentId}/`);
//     return response.data;
//   } catch (error) {
//     console.error("Error deleting route assignment:", error.response?.data || error);
//     throw error;
//   }
// };

// export const getRouteHistory = async () => {
//   try {
//     const response = await apiClient.get("/route-history/");
//     return response.data;
//   } catch (error) {
//     console.error("Error fetching route history:", error);
//     throw error;
//   }
// };

// export default apiClient;