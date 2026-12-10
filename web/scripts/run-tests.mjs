import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const projectDir = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const integration = process.argv.includes("--integration");
const files = integration
  ? ["lib/supabase/__tests__/remote-integration.test.ts"]
  : [
      "domain/__tests__/engine.test.ts",
      "lib/supabase/__tests__/supabase-foundation.test.ts",
      "lib/ai/__tests__/copilot-ai.test.ts",
    ];
const outDir = mkdtempSync(join(tmpdir(), "mednexus-tests-"));

function run(args, env = process.env) {
  const result = spawnSync(process.execPath, args, {
    cwd: projectDir,
    env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

try {
  // Explicit rootDir keeps emitted test paths stable across platforms and suites.
  const status = run([
    require.resolve("typescript/bin/tsc"),
    "--rootDir", "src", "--outDir", outDir, "--module", "commonjs",
    "--moduleResolution", "node", "--target", "ES2022", "--strict",
    "--esModuleInterop", "--skipLibCheck",
    ...files.map((file) => join("src", file)),
  ]);
  if (status !== 0) {
    process.exitCode = status;
  } else {
    const nodePath = [join(projectDir, "node_modules"), process.env.NODE_PATH].filter(Boolean).join(delimiter);
    process.exitCode = run(["--test", ...files.map((file) => join(outDir, file.replace(/\.ts$/, ".js")))],
      { ...process.env, NODE_PATH: nodePath });
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
