import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Teaches Vitest the "@/…" import shortcut that tsconfig.json defines for the
// app (e.g. "@/lib/booking-config" → "./lib/booking-config").
// 📖 Learn: Vite resolve.alias
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
})
