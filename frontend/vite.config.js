import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/react/" : "/",
  plugins: [react()],
  server: {
    proxy: {
      "/batata": "http://localhost:3000",
      "/login": "http://localhost:3000",
      "/logout": "http://localhost:3000",
      "/salas": "http://localhost:3000",
      "/sessao": "http://localhost:3000",
    },
  },
}));
