import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/ZED-App/",
  // ExcelJS is lazy-loaded only when XLSX export is requested.
  // Its separate on-demand chunk is intentionally larger than the default 500 kB warning threshold.
  build: { chunkSizeWarningLimit: 1000 }
});
