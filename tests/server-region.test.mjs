// The database (Neon project "omnirent") lives in AWS eu-central-1, Frankfurt.
// Every page and every save talks to it many times in a row, so the server
// code has to run next to it. Run in Vercel's default Washington region and
// each of those trips crosses the Atlantic: on staging a calendar save took
// 3.3 to 5.6 seconds that way, and 0.4 to 0.6 seconds from Frankfurt.
// If the database ever moves, move this region with it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("server functions run in Frankfurt, next to the database", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(config.regions, ["fra1"]);
});
