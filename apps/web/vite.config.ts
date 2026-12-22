import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tanstackStart({
      router: {
        generatedRouteTree: "./generated/route-tree.ts",
        routeFileIgnorePattern: "\\.test\\.",
      },
    }),
    react(),
  ],
});
