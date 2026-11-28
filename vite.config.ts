import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, the API runs on :3000 (npm run dev:server) and Vite proxies to it.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist/client", emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3000" },
  },
});
