import { beforeAll } from "vitest";

beforeAll(() => {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error(
      "DATABASE_URL must be set for integration tests (expected port 5433 and *_test database)."
    );
  }
  const parsed = new URL(rawUrl);
  const dbName = parsed.pathname.replace(/^\//, "");
  if (parsed.port !== "5433" || !dbName.endsWith("_test")) {
    throw new Error(
      `Refusing to run integration tests against non-test DB (${parsed.hostname}:${parsed.port}/${dbName}). Expected port 5433 and *_test DB.`
    );
  }
});
