// Test the text sent to jsPDF for every possible ordering of goal and payout.
// Actual PDF files, text bounds, links and QR are checked by test_scenarios.py.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const html = read("index.html");
const engine = html.slice(html.indexOf("const CALC ="), html.indexOf("Object.freeze(CALC)"));
const calc = Function(engine + "\nreturn CALC;")();
const build = Function(read("media/pdf/plan-pdf.js") + "\nreturn buildPlanPdf;")();

class TextRecorder {
  constructor() { this.pages = [[]]; }
  addPage() { this.pages.push([]); }
  getNumberOfPages() { return this.pages.length; }
  getTextWidth() { return 0; }
  splitTextToSize(text) { return [text]; }
  text(value) { this.pages.at(-1).push(value); }
  output() { return this.pages.map(lines => lines.join(" ").replaceAll(" ", " ")); }
}
for (const name of ["addFileToVFS", "addFont", "addImage", "circle", "line", "link", "rect",
  "roundedRect", "setDrawColor", "setFillColor", "setFont", "setFontSize", "setLineWidth",
  "setProperties", "setTextColor"]) {
  TextRecorder.prototype[name] = () => {};
}
const assets = { jsPDF: TextRecorder, fonts: [], img: {}, qr: { rows: [] } };
const rub = value => Math.round(value) + " ₽";
const startYear = 2026;
let checked = 0;
for (let startMonth = 0; startMonth < 12; startMonth++) {
  const calYear = i => startYear + Math.floor((startMonth + i) / 12);
  const calDate = i => "М" + ((startMonth + i) % 12 + 1) + " " + calYear(i);
  const params = { startYear, startMonth, monthly: 1000, first: 100000, k: 0.25, reinvest: false };
  const { hist } = calc.simulate(params);
  const base = { ...params, hist, calYear, calDate, rub, plural: (_, words) => words[0],
    sex: "f", rate: calc.RATE, dateTxt: calDate(0) };

  // Vary the threshold, keeping the cash flows fixed. Also exercise no hit.
  for (let month = 1; month <= hist.length + 1; month++) {
    const g = month <= hist.length ? month : null;
    const target = g ? Math.floor(hist[g - 1].value) : 50000000;
    assert.equal(hist.findIndex(row => row.value >= target), g ? g - 1 : -1);
    const index = (g || hist.length) - 1;
    const when = calDate(index), balance = rub(hist[index].value);
    const without = Math.ceil((target - params.first) / params.monthly);
    for (let years = 0; years <= 15; years++) {
      const po = { payAge: 55, m: years * 12, basis: !years ? "now" : years === 15 ? "15y" : "age" };
      const pm = po.m || 180;
      for (const phone of [false, true]) {
        const pages = build({ ...base, age: 55 - years, po, pm, g, target, without }, phone, assets, "");
        const table = pages[3];
        assert.ok(pages.slice(0, 4).every(text => text.includes(balance)));
        if (g) {
          assert.ok(pages.slice(0, 4).every(text => text.includes(when)));
          const mark = target === 1000000 ? "Первый миллион" : "Цель достигнута";
          assert.ok(table.includes(calYear(index) + " " + mark + " · " + when.split(" ")[0] + " " + balance));
        } else {
          assert.ok(!table.includes("Цель достигнута") && table.includes("До цели не хватает"));
        }
        assert.ok(table.includes(rub(hist[Math.max(index, pm - 1)].value)));
        checked++;
      }
    }
  }
}
console.log({ checked });
