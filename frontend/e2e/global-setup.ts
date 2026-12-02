// Before any test: bring the test database to the latest schema and catalog (the same steps a
// deploy runs), and clear old sign-in code files.
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { apiEnv, backend, CODE_DIR, python } from "../playwright.config";

export default function globalSetup() {
  rmSync(CODE_DIR, { recursive: true, force: true });
  const env = { ...process.env, ...apiEnv };
  execFileSync(python, ["-m", "alembic", "upgrade", "head"], { cwd: backend, env, stdio: "inherit" });
  execFileSync(python, ["-m", "app.catalog", "--apply"], { cwd: backend, env, stdio: "inherit" });
}
