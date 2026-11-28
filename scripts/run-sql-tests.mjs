#!/usr/bin/env node
// Runs every supabase/tests/*.test.sql against DATABASE_URL (never point this at production).
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
const url = process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (/ubkpgylpykejjeserkev/.test(url)) { console.error("Refusing to run destructive tests against production."); process.exit(2); }
let failed = 0;
for (const f of readdirSync("supabase/tests").filter((f) => f.endsWith(".test.sql")).sort()) {
  try {
    const out = execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-q", "-f", `supabase/tests/${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log(`✔ ${f}`); if (out.trim()) console.log(out.trim());
  } catch (e) {
    failed++; console.error(`✘ ${f}\n${(e.stderr || e.message).toString().split("\n").filter((l) => /FAIL|ERROR|passed/.test(l)).join("\n")}`);
  }
}
process.exit(failed ? 1 : 0);
