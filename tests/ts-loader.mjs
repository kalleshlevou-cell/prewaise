import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }

    if (specifier.startsWith("@/")) {
      const candidate = path.join(projectRoot, "src", specifier.slice(2));
      const tsPath = candidate.endsWith(".ts") ? candidate : `${candidate}.ts`;
      if (existsSync(tsPath)) {
        return {
          shortCircuit: true,
          url: pathToFileURL(tsPath).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});
