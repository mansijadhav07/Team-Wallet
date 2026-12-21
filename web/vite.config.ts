import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // In development the web app calls /api on its own origin and Vite forwards it to the API.
  server: { proxy: { "/api": "http://localhost:3000" } },
  test: { environment: "node" },
});
