/**
 * @file Vite configuration for the dev server, the production build and the Vitest test runner.
 *
 * The dev and preview servers forward /api to server_api, whose address
 * SERVER_API_URL sets, so the app calls the server on its own origin.
 */

import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const SERVER_API_URL = process.env.SERVER_API_URL ?? "http://localhost:3000";
const API_PATH_PREFIX = /^\/api/;

const API_PROXY = {
  "/api": { target: SERVER_API_URL, changeOrigin: true, rewrite: (path) => path.replace(API_PATH_PREFIX, "") },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy: API_PROXY },
  preview: { proxy: API_PROXY },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.js"],
    testTimeout: 15_000,
  },
});
