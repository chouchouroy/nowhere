import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { playtestSlice } from "./playtest-slice.mjs";

export default defineConfig({
  plugins: [react(), playtestSlice()],
  optimizeDeps: { exclude: ["@huggingface/transformers"] },
  server: { host: "127.0.0.1", port: 5173, fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] } },
  preview: { port: 4173 },
});
