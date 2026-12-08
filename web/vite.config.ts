import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ["@huggingface/transformers"] },
  server: { port: 5173, fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] } },
  preview: { port: 4173 },
});
