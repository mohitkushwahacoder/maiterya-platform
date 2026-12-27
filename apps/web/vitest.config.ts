import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["core/**/*.test.ts", "tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@core": path.resolve(__dirname, "core"),
      "@db": path.resolve(__dirname, "db"),
    },
  },
});
