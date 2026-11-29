// Zero-dependency unit tests: Node's built-in test runner runs the .ts sources directly (type stripping).
// These module hooks give the runner what the bundler normally does:
//   "@/x"  → <repo>/src/x          (tsconfig "paths")
//   "./x"  → ./x.ts | ./x/index.ts (extensionless imports, moduleResolution "bundler")
//   import { useState } from "react" (react's CJS entry picks its build at runtime, so Node cannot see
//   its named exports; it is re-exported here as ESM with the names it really has)
// Loaded with `node --import ./tests/unit/setup/resolve.mjs --test …` (see package.json "test").
import { createRequire, registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const src = path.join(root, "src");
const CANDIDATES = ["", ".ts", ".mts", ".js", ".mjs", "/index.ts", "/index.js"];
const require = createRequire(path.join(root, "package.json"));
// Resolved before the hooks are registered, so the shim's own require() does not loop back into it.
const CJS_INTEROP = new Map(["react"].map((name) => [name, require.resolve(name)]));
const SHIM = "unit-test-cjs:";
// Only our own sources use bundler-style imports; node_modules keep Node's resolution untouched.
const OWN = [src, path.join(root, "tests")].map((d) => pathToFileURL(d).href + "/");

function findFile(base) {
  for (const suffix of CANDIDATES) {
    const f = base + suffix;
    if (existsSync(f) && statSync(f).isFile()) return f;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (CJS_INTEROP.has(specifier)) return { url: SHIM + specifier, shortCircuit: true };
    let base = null;
    if (specifier.startsWith("@/")) base = path.join(src, specifier.slice(2));
    else if ((specifier.startsWith("./") || specifier.startsWith("../")) && OWN.some((u) => context.parentURL?.startsWith(u))) {
      base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    const file = base ? findFile(base) : null;
    return nextResolve(file ? pathToFileURL(file).href : specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(SHIM)) {
      const file = CJS_INTEROP.get(url.slice(SHIM.length));
      const names = Object.keys(require(file)).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== "default");
      const source = `import { createRequire } from "node:module";
const m = createRequire(${JSON.stringify(pathToFileURL(file).href)})(${JSON.stringify(file)});
export default m;
export const { ${names.join(", ")} } = m;`;
      return { format: "module", source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
