import { test } from "node:test";
import assert from "node:assert/strict";
import { TIMELINE } from "@/features/atlas/timeline";

// The edition's "On this day" matches timeline dates by month and day; every full date must parse that way.
test("timeline dates are YYYY, YYYY-MM or YYYY-MM-DD", () => {
  for (const e of TIMELINE) assert.match(e.date, /^\d{4}(-\d{2}(-\d{2})?)?$/, e.title);
});
