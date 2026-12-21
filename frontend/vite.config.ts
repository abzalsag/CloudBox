import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
  const port = loadEnv(mode, "..", "API_PORT").API_PORT || "8080";
  const proxy = { "/api": { target: "http://127.0.0.1:" + port } };
  return {
    plugins: [react(), tailwind()],
    server: { port: 5180, proxy },
    preview: { proxy },
  };
});
