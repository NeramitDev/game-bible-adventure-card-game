import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = dirname(fileURLToPath(import.meta.url));
const alias = { "@": resolve(__dirname, "./src") };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: [
            "tests/content/**/*.test.ts",
            "tests/domain/**/*.test.ts",
            "tests/ui/**/*.test.{ts,tsx}",
          ],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "int",
          environment: "node",
          fileParallelism: false,
          include: ["tests/server/**/*.test.ts"],
          setupFiles: ["./tests/setup-pg.ts"],
        },
      },
    ],
  },
});
