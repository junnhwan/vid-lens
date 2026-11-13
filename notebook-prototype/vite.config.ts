import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  base: "/preview/",
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5180 },
  preview: { host: "127.0.0.1", port: 4180 },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
