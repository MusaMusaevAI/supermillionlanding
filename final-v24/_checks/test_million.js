// Полный перебор разных денежных потоков для цели 1 млн ₽ при ставке лендинга.
// Пол и возраст влияют на доступность вычета и на дату выплат, но дата выплат
// не должна отрезать историю. Оба варианта учёта вычета проверяются отдельно.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function source(file) {
  const page = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const engine = page.slice(page.indexOf("const CALC ="), page.indexOf("Object.freeze(CALC)"));
  const findMonthly = page.match(/  function requiredMonthly\(p, months\).*$/m)[0];
  return engine + "\n" + findMonthly;
}

const code = source("index.html");
assert.equal(source("modules/plan-calc/index.html"), code);
const { CALC, requiredMonthly } = Function(code + "\nreturn { CALC, requiredMonthly };")();
const target = 1000000;
let flows = 0, terms = 0, latest = 0;
for (let startMonth = 0; startMonth < 12; startMonth++) {
  for (const k of [1, 0.5, 0.25]) {
    for (const first of [0, 10000, 50000, 100000]) {
      for (const reinvest of [false, true]) {
        const p = { startMonth, k, first, reinvest, target };
        let previousHit = Infinity;
        for (let monthly = 500; monthly <= 500000; monthly += 100) {
          const { hist, goalMonths } = CALC.simulate({ ...p, monthly });
          const index = hist.findIndex(h => h.value >= target);
          assert.ok(index >= 0 && goalMonths === index + 1 && goalMonths <= previousHit);
          assert.ok(hist.every((h, i) => Number.isFinite(h.value) && (!i || h.value > hist[i - 1].value)));
          latest = Math.max(latest, goalMonths);
          previousHit = goalMonths;
          flows++;
        }
        for (let months = 24; months <= 180; months += 12) {
          const monthly = Math.max(500, requiredMonthly(p, months));
          const hit = amount => CALC.simulate({ ...p, monthly: amount, maxMonths: months }).goalMonths;
          assert.ok(monthly <= 500000 && monthly % 100 === 0 && hit(monthly));
          assert.ok(monthly === 500 || !hit(monthly - 100));
          terms++;
        }
      }
    }
  }
}
console.log({ flows, terms, latest });
