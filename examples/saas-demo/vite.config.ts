import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { bendVitePlugin } from "@bend/vite-plugin";

export default defineConfig({
  plugins: [bendVitePlugin({ hud: true }), react()],
});
