import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const outDir = path.join(projectRoot, ".test-dist");
const tscBin = require.resolve("typescript/bin/tsc");

let exitCode = 1;
rmSync(outDir, { recursive: true, force: true });

try {
  const compile = spawnSync(
    process.execPath,
    [tscBin, "-p", path.join(projectRoot, "tsconfig.test.json")],
    { cwd: projectRoot, stdio: "inherit" },
  );

  if (compile.status !== 0) {
    exitCode = compile.status ?? 1;
  } else {
    const testFiles = readdirSync(path.join(outDir, "tests"))
      .filter((file) => file.endsWith(".test.js"))
      .map((file) => path.join(outDir, "tests", file));

    const run = spawnSync(
      process.execPath,
      [
        "-r",
        path.join(projectRoot, "tests", "cjs-loader.cjs"),
        "--test",
        ...testFiles,
      ],
      { cwd: projectRoot, stdio: "inherit" },
    );

    exitCode = run.status ?? 1;
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

process.exit(exitCode);
