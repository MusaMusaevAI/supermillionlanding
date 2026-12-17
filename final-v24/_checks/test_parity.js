/* Direct comparison against v23, including the last month of each history. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const archive = path.join(root, "release/final-v24-server.zip");
const unpacked = execFileSync("unzip", ["-p", archive, "public/index.html"], { encoding: "utf8" });
const engine = page => [
  page.match(/const CALC =[\s\S]+?Object\.freeze\(CALC\)/)[0],
  page.match(/  function requiredMonthly\(p, months\).*$/m)[0],
  page.match(/  function payout\(\).*$/m)[0],
].join(";\n");
const prior = engine(read("../final-v23/index.html"));
const current = engine(read("index.html"));
assert.equal(prior, current);
assert.equal(prior, engine(read("release/public/index.html")));
assert.equal(prior, engine(unpacked));
const simulate = src => Function(src + "\nreturn CALC.simulate;")();
const a = simulate(prior), b = simulate(engine(unpacked));
let cases = 0, balances = 0;
for (let startMonth = 0; startMonth < 12; startMonth++)
  for (const k of [1, .5, .25])
    for (const first of [0, 100000])
      for (const reinvest of [false, true])
        for (const monthly of [500, 2000, 3000, 5000, 9700, 15000, 500000])
          for (const target of [500000, 1000000, 50000000]) {
            const params = { startMonth, k, first, reinvest, monthly, target };
            const old = a(params), updated = b(params);
            assert.deepEqual(updated, old);
            assert.equal(updated.hist.length, 480);
            balances += updated.hist.length;
            cases++;
          }
assert.equal(cases, 3024);
console.log(JSON.stringify({ cases, balances, differences: 0,
  engineSHA256: crypto.createHash("sha256").update(current).digest("hex"),
  zipSHA256: crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex") }));
