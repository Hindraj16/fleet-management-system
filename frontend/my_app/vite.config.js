
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],

  server: {
<<<<<<< HEAD
    host: "0.0.0.0",    // Assece the network port    3hC!9mcLb5B.#/. 
=======
    host: "0.0.0.0",
>>>>>>> 48461a68a9e39b0e6b5912bb5aa8e49abc7acd7e
    port: 5173,

    allowedHosts: [
      "sighing-distort-reveal.ngrok-free.dev",
    ],

    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
