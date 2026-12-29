import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["core/**/*.test.ts", "ui/**/*.test.ts", "tests/**/*.test.ts"],
    env: {
      // isolated in-memory SQLite per test process (never touches data/maiterya.db)
      MAITERYA_DB_FILE: ":memory:",
    },
  },
  resolve: {
    alias: {
      "@core": path.resolve(__dirname, "core"),
      "@db": path.resolve(__dirname, "db"),
    },
  },
});
