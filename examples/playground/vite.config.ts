import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { creakVitePlugin } from "@creak/vite-plugin";

export default defineConfig({
  plugins: [creakVitePlugin({ hud: true }), react()],
});
