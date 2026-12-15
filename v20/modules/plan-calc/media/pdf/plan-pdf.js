(function () {
  "use strict";
  // Цвета и шрифты из kit/gazfond.css. Размеры макета в пунктах PDF.
  var C = {
    ink: "#1C1F35", ink2: "#283069", muted: "#515974",
    white: "#FFFFFF", card: "#F4F5FF", line: "#DADEEF", check: "#9099B5",
    blue: "#0051FF", sky: "#67A9FF", warm: "#FF7D4A"
  };

  window.buildPlanPdf = function (D, mode) {
    return Promise.resolve().then(function () { return build(D, mode); });
  };

  function build(D, mode) {
    var jsPDF = window.jspdf.jsPDF, phone = mode === "phone";
    var G = phone ? { w: 360, h: 780, m: 24 } : { w: 841.89, h: 595.28, m: 44 };
    var W = G.w - G.m * 2, MM = 2.8346, pages = phone ? 8 : 7, pageNo = 0;
    var doc = new jsPDF({ unit: "pt", format: [G.w, G.h], orientation: phone ? "portrait" : "landscape", compress: true });
    doc.addFileToVFS("Inter-500.ttf", window.__PDF_FONT_500); doc.addFont("Inter-500.ttf", "Inter", "normal");
    doc.addFileToVFS("Inter-700.ttf", window.__PDF_FONT_700); doc.addFont("Inter-700.ttf", "Inter", "bold");
    [500, 700].forEach(function (weight) {
      var file = "InterDisplay-" + weight + ".ttf";
      doc.addFileToVFS(file, window["__PDF_DISPLAY_" + weight]);
      doc.addFont(file, "InterDisplay", weight === 700 ? "bold" : "normal");
    });
    doc.setProperties({ title: "Личный план · Цель миллион", subject: "Предварительный расчёт программы долгосрочных сбережений", author: "by Musa Musaev", creator: "by Musa Musaev" });
    var rub = D.rub, NB = " ";

    var m = G.m, right = G.w - m, gap = 28, HW = (W - gap) / 2, X2 = right - HW;
    function fill(c) { doc.setFillColor(c); }
    function stroke(c) { doc.setDrawColor(c); }
    function color(c) { doc.setTextColor(c); }
    function font(size, bold) {
      doc.setFont(size >= 16 ? "InterDisplay" : "Inter", bold ? "bold" : "normal");
      doc.setFontSize(size);
    }
    function fit(text, size, width, bold) {
      while (size > 8 && tw(text, size, bold) > width) size -= 0.25;
      return size;
    }
    function tw(s, size, bold) { font(size, bold); return doc.getTextWidth(String(s)); }

    // Число и единица измерения должны оставаться на одной строке.
    function typeset(text) {
      return String(text).replace(/(\d) (лет|год(?:а|у)?|месяц(?:а|ев)?|млн|тыс\.|%|₽)(?=[\s.,]|$)/g, "$1" + NB + "$2");
    }
    function T(str, x, y, o) {
      o = o || {}; var size = o.size || 10; font(size, o.bold); color(o.color || C.ink);
      var lh = size * (o.lh || 1.32), lines = o.maxW ? doc.splitTextToSize(typeset(str), o.maxW) : [String(str)];
      lines.forEach(function (ln, i) { doc.text(ln, x, y + size * 0.8 + i * lh, { align: o.align || "left", charSpace: o.cs || 0 }); });
      return y + lines.length * lh;
    }
    function TH(str, size, maxW, lh, bold) { font(size, bold); return doc.splitTextToSize(typeset(str), maxW).length * size * (lh || 1.32); }

    function RT(runs, x, y, o) {
      var size = o.size, lh = size * (o.lh || 1.4), maxW = o.maxW, toks = [];
      runs.forEach(function (r) { typeset(r[0]).split(/( +)/).forEach(function (t) { if (t) toks.push([t, !!r[1]]); }); });
      var lines = [[]], cw = 0;
      toks.forEach(function (t) {
        var w = tw(t[0], size, t[1]), sp = /^ +$/.test(t[0]);
        if (!sp && cw + w > maxW && lines[lines.length - 1].length) { lines.push([]); cw = 0; }
        if (sp && !lines[lines.length - 1].length) return;
        lines[lines.length - 1].push([t[0], t[1], w]); cw += w;
      });
      if (o.measure) return lines.length * lh;
      lines.forEach(function (ln, i) {
        var cx = x;
        ln.forEach(function (t) { font(size, t[1]); color(t[1] ? (o.bcolor || C.ink) : (o.color || C.ink2)); doc.text(t[0], cx, y + size * 0.8 + i * lh); cx += t[2]; });
      });
      return y + lines.length * lh;
    }
    function rr(x, y, w, h, r, c) { fill(c); doc.roundedRect(x, y, w, h, Math.min(r, h / 2, w / 2), Math.min(r, h / 2, w / 2), "F"); }
    function rrS(x, y, w, h, r, c, lw) { stroke(c); doc.setLineWidth(lw || 0.8); doc.roundedRect(x, y, w, h, Math.min(r, h / 2), Math.min(r, h / 2), "S"); }
    function dot(x, y, r, c) { fill(c); doc.circle(x, y, r, "F"); }
    function hr(x1, x2, y) { stroke(C.line); doc.setLineWidth(0.6); doc.line(x1, y, x2, y); }
    function checkbox(x, y, s) { rrS(x, y, s, s, s * 0.25, C.check, 0.85); }

    function art(name, x, y, side) {
      if (D.img[name]) doc.addImage(D.img[name], "JPEG", x, y, side, side, name, "FAST");
    }

    // Постоянная белая область вокруг синего логотипа, навигация и дата.
    function top(section) {
      pageNo++;
      var lh = phone ? 30 : 34, lw = lh * (D.img.logoRatio || 703 / 452), y = phone ? 20 : 26;
      if (D.img.logo) doc.addImage(D.img.logo, "PNG", m, y, lw, lh, "logo", "FAST");
      var label = section || (phone ? D.dateTxt : "Личный план");
      var cx = m + lw + (phone ? 14 : 18);
      var fs = fit(label, phone ? 10.5 : 11, right - cx - (phone ? 58 : 210), true);
      T(label, cx, y + (lh - fs) / 2, { size: fs, bold: true, color: C.ink2 });
      if (!phone) T(D.dateTxt, right - 70, y + 12, { size: 10, color: C.muted, align: "right" });
      T(pageNo + "  /  " + pages, right, y + (lh - 11) / 2, { size: 11, color: C.blue, bold: true, align: "right" });
      hr(m, right, phone ? 65 : 76);
    }
    function foot() {
      if (phone) return;
      var y = G.h - 42;
      hr(m, right, y);
      var legal = "АО «НПФ ГАЗФОНД пенсионные накопления» · лицензия Банка России № 430";
      T(pageNo === pages || pageNo === 1 ? legal : "Цель миллион · личный план", m, y + 12, { size: 8.5, color: C.muted });
      T("Расчёт предварительный, доход не гарантирован", right, y + 12, { size: 8.5, color: C.muted, align: "right" });
    }
    function head(section, title, sub, image) {
      doc.addPage([G.w, G.h]);
      fill(C.white); doc.rect(0, 0, G.w, G.h, "F");
      top(section);
      var side = phone ? 74 : 102, y = phone ? 78 : 85, maxW = W - side - 12;
      var size = phone ? 22 : 29;
      var height = TH(title, size, maxW, 1.08, true) + (sub ? 7 + TH(sub, 12, maxW, 1.28) : 0);
      var band = Math.max(side, height);
      art(image, right - side, y + (band - side) / 2, side);
      var end = T(title, m, y + (band - height) / 2, { size: size, bold: true, maxW: maxW, lh: 1.08 });
      if (sub) T(sub, m, end + 7, { size: 12, color: C.muted, maxW: maxW, lh: 1.28 });
      return y + band + (phone ? 14 : 10);
    }

    var hp = D.hp, V = D.V, full = D.now15 ? "через 15 лет" : D.yrs;
    var milWord = D.mil ? "Первый миллион" : "Цель " + rub(D.target);
    var ratioTxt = "×" + (Math.round(D.ratio * 10) / 10).toFixed(1).replace(".", ",");
    var disclaimer = "Расчёт предварительный и не является гарантией дохода. Доходность 10 % годовых взята для примера, доход от фонда не гарантирован. Господдержка до 36 000 ₽ в год в первые 10 лет при взносах от 2 000 ₽ в год, размер зависит от официального дохода. Налоговый вычет от 13 до 22 % от взносов (не более чем с 400 000 ₽ в год) возвращает ФНС по вашему заявлению, в расчёте взято 13 %. Выплаты по общему правилу доступны через 15 лет действия договора либо с 55 лет женщинам и 60 лет мужчинам. При досрочном расторжении выплачивается выкупная сумма, она может быть меньше внесённого. Средства застрахованы АСВ на сумму до 2,8 млн ₽. " + D.paramsTxt;
    var src = [
      { k: "Ваши взносы", d: rub(D.monthly) + " в месяц" + (D.months ? ", " + D.months + " " + D.plural(D.months, ["месяц", "месяца", "месяцев"]) : "") + (D.first ? ", старт " + rub(D.first) : "") + ". Можно менять и пропускать", dS: rub(D.monthly) + " × " + D.months + " " + D.plural(D.months, ["месяц", "месяца", "месяцев"]), v: rub(hp.contrib), c: C.blue },
      { k: "Господдержка", d: D.cofinRatio + ", до 36 000 ₽ в год, первые 10 лет", dS: "первые 10 лет", v: "+ " + rub(hp.cofin), c: C.warm },
      { k: "Налоговый вычет", d: D.reinvest ? "13 % от взносов, возвращаете его на счёт" : "вернётся вам, в сумму на счёте не входит", dS: D.reinvest ? "13 %, на счёт" : "не на счёт", v: D.reinvest ? "+ " + rub(hp.ded) : "0 ₽", c: C.ink2 },
      { k: "Доход от фонда, прогноз", d: "при доходности 10 % годовых, взята для примера", dS: "10 % годовых, для примера", v: "+ " + rub(hp.inc), c: C.sky }
    ];

    function bar4(x, y, w, h) {
      var t = V || 1, parts = [[hp.contrib, C.blue], [hp.cofin, C.warm], [hp.ded, C.ink2], [hp.inc, C.sky]].filter(function (p) { return p[0] > 0; }), gap = 1.8, cx = x;
      var usable = w - gap * (parts.length - 1);
      parts.forEach(function (p, i) {
        var pw = p[0] / t * usable;
        rr(cx, y, pw, h, 3, p[1]);
        cx += pw + gap;
      });
    }
    function button(x, y, w, h, label, url, sub) {
      rr(x, y, w, h, 12, C.blue);
      T(label, x + w / 2, y + (sub ? h * 0.2 : h / 2 - 7.5), { size: phone ? 14.25 : 14, bold: true, color: C.white, align: "center" });
      if (sub) T(sub, x + w / 2, y + h * 0.58, { size: 8.5, color: C.white, align: "center" });
      doc.link(x, y, w, h, { url: url });
    }
    function qr(x, y, size) {
      if (!window.__PDF_QR) return;
      var rows = window.__PDF_QR.rows, n = rows.length, cell = size / n;
      fill(C.white); doc.rect(x - cell * 2, y - cell * 2, size + cell * 4, size + cell * 4, "F");
      fill(C.ink);
      rows.forEach(function (r, ry) { for (var rx = 0; rx < n; rx++) if (r.charAt(rx) === "1") doc.rect(x + rx * cell, y + ry * cell, cell + 0.15, cell + 0.15, "F"); });
      doc.link(x, y, size, size, { url: window.__PDF_QR.url });
    }
    function payWord() { return D.now15 ? "Через 15 лет" : "Выплаты станут доступны"; }

    function cover() {
      top();
      var maxW = phone ? W : 434;
      var y = T("Ваш план «Цель миллион»", m, phone ? 96 : 127,
        { size: phone ? 21 : 24, bold: true, lh: 1.15 }) + 14;
      var amount = D.coverBig || rub(V);
      var size = fit(amount, phone ? 48 : 64, maxW, true);
      y = T(amount, m, y, { size: size, bold: true, color: C.blue, lh: 1.08 }) + 10;
      y = T(D.coverTxt || D.whenTxt, m, y,
        { size: phone ? 14 : 15, color: C.ink2, maxW: maxW, lh: 1.4 });
      if (phone) {
        var side = Math.min(256, 545 - y);
        art("goal", (G.w - side) / 2, y + (556 - y - side) / 2, side);
      } else {
        art("goal", right - 314, 88, 314);
      }

      var cy = phone ? 568 : y + 22;
      var cx = m;
      D.chips.forEach(function (c, i) {
        var fs = phone ? 12 : 10.5, w = tw(c, fs, false);
        if (!phone && i > 0 && cx + w > m + maxW) { cx = m; cy += 22; }
        if (cx !== m) { dot(cx - 11, cy + 5, 2.2, C.warm); }
        if (phone) dot(cx + 3, cy + 6, 3, i === 0 ? C.warm : C.sky);
        var end = T(c, cx + (phone ? 16 : 0), cy, { size: fs, color: C.muted, maxW: phone ? W - 16 : maxW });
        if (phone) cy = end + 9; else cx += w + 22;
      });
      if (phone) {
        hr(m, right, 714);
        T("Листайте: откуда деньги, дорожная карта и первые шаги", m, 731, { size: 10.5, color: C.muted, maxW: W });
        return;
      }
      var facts = [
        ["Ваши взносы за " + D.pmYears + " " + D.plural(D.pmYears, ["год", "года", "лет"]), rub(hp.contrib), "остальное добавят государство, вычет и доход от фонда"],
        [milWord, D.gIn, D.gYear ? "в " + D.gYear + " году" : "при таком взносе"],
        ["Если получать 10 лет", "около " + rub(D.pay10), "в месяц, без учёта дохода в период выплат"]
      ];
      var fw = W / 3, fy = 412;
      rr(m, fy, W, 118, 16, C.card);
      facts.forEach(function (f, i) {
        var fx = m + i * fw + 18, space = fw - 36;
        if (i) { stroke(C.line); doc.setLineWidth(1); doc.line(fx - 18, fy + 22, fx - 18, fy + 96); }
        T(f[0], fx, fy + 18, { size: 10.5, color: C.muted, maxW: space });
        T(f[1], fx, fy + 39, { size: fit(f[1], 21, space, true), bold: true, color: C.ink2 });
        T(f[2], fx, fy + 73, { size: 9.5, color: C.muted, maxW: space, lh: 1.36 });
      });
      foot();
    }

    function sources() {
      var y0 = head("План на одной странице", "Откуда возьмутся " + D.shortRub(V) + NB + "₽",
        phone ? "" : "Вы вносите " + rub(hp.contrib) + ". Ещё " + rub(hp.add) + " добавят другие источники", "sources");
      var y = y0, width = phone ? W : HW;
      bar4(m, y, width, 14);
      y += 24;
      src.forEach(function (s) {
        var row = phone ? 78 : 60;
        dot(m + 5, y + (phone ? 24 : 17), 5, s.c);
        var fs = phone ? 13 : 11.5;
        var vs = fit(s.v, phone ? 14 : 13, width - 27 - tw(s.k, fs, true), true);
        T(s.k, m + 18, y + (phone ? 17 : 11), { size: fs, bold: true });
        T(s.v, m + width, y + (phone ? 17 : 11) + (fs - vs) * 0.8, { size: vs, bold: true, align: "right" });
        T(phone ? s.dS : s.d, m + 18, y + (phone ? 41 : 29), { size: phone ? 11.5 : 9.5, color: C.muted, maxW: width - 24 });
        y += row; hr(m, m + width, y);
      });
      y += 18;
      var label = (phone ? "Итого " : "На счёте ") + full;
      var ts = fit(rub(V), 23, width - tw(label, 12, true) - 10, true);
      T(label, m, y + (ts - 12) * 0.8, { size: 12, bold: true, color: C.ink2 });
      T(rub(V), m + width, y, { size: ts, bold: true, color: C.blue, align: "right" });
      var x = phone ? m : X2;
      y = phone ? y + 59 : y0;
      var runs = [["По этому расчёту ", 0], ["каждый ваш рубль превращается примерно в " + ratioTxt.slice(1) + NB + "₽", 1], [". Без учёта дохода от фонда это ", 0], [rub(D.noInc), 1], [": ваши взносы, господдержка" + (D.reinvest ? " и вычет" : ""), 0]];
      var rruns = [["Каждый ваш рубль превращается примерно в ", 0], [ratioTxt.slice(1) + NB + "₽", 1], [". Без учёта дохода от фонда это ", 0], [rub(D.noInc), 1]];
      var message = phone ? rruns : runs, rw = width - 36, fs = phone ? 12.5 : 10.5;
      var rh = RT(message, 0, 0, { size: fs, maxW: rw, lh: 1.4, measure: true });
      rr(x, y, width, 78 + rh, 16, C.card);
      T(ratioTxt, x + 18, y + 12, { size: 36, color: C.blue, bold: true });
      RT(message, x + 18, y + 60, { size: fs, maxW: rw, lh: 1.4 });
      if (phone) return;
      y += 88 + rh;
      var tri = [[milWord, D.gYear ? "в " + D.gYear + " году" : "позже 40 лет", D.gIn], [D.now15 ? "Выплаты по возрасту" : payWord(), D.now15 ? "уже доступны" : "в " + D.payYear + " году", D.now15 ? "в плане сумма через 15 лет" : full], ["Господдержка идёт", Math.max(0, D.govTo - D.govFrom + 1) + " " + D.plural(Math.max(0, D.govTo - D.govFrom + 1), ["год", "года", "лет"]), "с " + D.govFrom + " по " + D.govTo + " год"]];
      tri.forEach(function (f, i) {
        var row = (532 - (y0 + 88 + rh)) / tri.length;
        if (i) hr(x, right, y);
        T(f[0], x, y + row / 2 - 15, { size: 10.5, bold: true });
        T(f[2], x, y + row / 2 + 3, { size: 10, color: C.muted });
        T(f[1], right, y + row / 2 - 8, { size: fit(f[1], 15, 145, true), bold: true, color: C.ink2, align: "right" });
        y += row;
      });
      foot();
    }

    function dates() {
      var y = head("Три даты вашего плана", "Когда и сколько", "", "dates");
      var big = [
        [milWord, D.gYear ? String(D.gYear) : "40+ лет", C.blue, C.card, D.gIn + (D.gYear ? ", на счёте " + rub(D.target) + " и больше" : "")],
        ["Господдержка получена полностью", String(D.govTo), C.ink2, C.card, "всего " + rub(D.cofinAll) + " за " + Math.max(0, D.govTo - D.govFrom + 1) + " " + D.plural(Math.max(0, D.govTo - D.govFrom + 1), ["год", "года", "лет"])],
        [D.now15 ? "Через 15 лет на счёте" : payWord(), D.now15 ? String(D.startYear + 15) : String(D.payYear), C.white, C.blue, rub(V) + ", например около " + rub(D.pay10) + " в месяц 10 лет"]
      ];
      var row = (G.h - y - 32) / big.length;
      big.forEach(function (b, i) {
        var ink = i === 2 ? C.white : C.ink;
        rr(m, y, W, row - 12, 16, b[3]);
        T(b[0], m + 18, y + 18, { size: 13, bold: true, color: ink });
        T(b[1], m + 18, y + 42, { size: 54, bold: true, color: b[2] });
        T(b[4], m + 18, y + 111, { size: 12, color: ink, maxW: W - 36, lh: 1.35 });
        y += row;
      });
    }

    function roadmap() {
      var start = head("Дорожная карта", D.now15 ? "Год за годом" : "Год за годом до выплат",
        phone ? "Сумма на счёте в конце года" : "Сумма на счёте в конце каждого года. Отмечайте пройденные годы", "map");
      var Y = D.years, half = Math.ceil(Y.length / 2);
      var split = !phone && Y.length > 8;
      var cols = split ? [Y.slice(0, half), Y.slice(half)] : [Y];
      var width = split ? HW : W;
      // Для короткого плана оставляем место под полосы роста суммы.
      var compactPlan = Y.length <= (phone ? 7 : 4);
      var row = Math.min(compactPlan ? (phone ? 176 : 130) : (phone ? 68 : 60), (phone ? 748 - start : 509 - start) / cols[0].length);
      cols.forEach(function (col, ci) {
        var x = ci ? X2 : m, lx = x + (phone ? 45 : 44), ex = lx + 13;
        var ax = x + width - (phone ? 0 : 24);
        stroke(C.line); doc.setLineWidth(1.5);
        var firstDot = start + row / 2 - (compactPlan ? 12 : 0);
        doc.line(lx, firstDot, lx, firstDot + row * (col.length - 1));
        col.forEach(function (r, i) {
          var mid = start + (i + 0.5) * row, fin = r.cls.indexOf("fin") >= 0;
          var hl = r.cls && r.cls !== "gov";
          if (hl) rr(x - 7, mid - row / 2 + 1, width + 14, row - 2, 9, fin ? C.ink2 : C.card);
          if (compactPlan) {
            var barWidth = ax - ex;
            rr(ex, mid + 12, barWidth, 10, 4, fin ? C.muted : C.line);
            rr(ex, mid + 12, Math.max(2, barWidth * r.v / (V || 1)), 10, 4, fin ? C.sky : C.blue);
            mid -= 12;
          }
          var ink = fin ? C.white : C.ink;
          var size = compactPlan ? 13 : phone ? 12 : 11;
          T(String(r.y), x, mid - size / 2, { size: size, bold: true, color: ink });
          dot(lx, mid, hl ? 6 : 4, fin ? C.white : r.cls === "gov" ? C.warm : C.blue);
          if (!hl) dot(lx, mid, 2, C.white);
          var amount = rub(r.v);
          var runs = [[r.evB, 1], [r.ev, 0]];
          if (phone) {
            var evTxt = (r.evB + r.ev)
              .replace("Старт. Первые взносы до 31 декабря", "Старт. Взносы до 31 декабря")
              .replace(/^Первая господдержка.*$/, "Первая господдержка")
              .replace("Доход от фонда за год больше господдержки", "Доход больше господдержки")
              .replace("Последний год, за который начислят господдержку", "")
              .replace("Выплаты доступны. Вы выбираете, как получать", "Выплаты доступны")
              .replace(/^Господдержка получена полностью:.*$/, "Господдержка получена")
              .replace("Господдержка за год ", "Господдержка ");
            var bEnd = r.evB ? Math.min(evTxt.length, r.evB.replace(/[.:]$/, "").length + 1) : 0;
            runs = [[evTxt.slice(0, bEnd), 1], [evTxt.slice(bEnd), 0]];
          }
          var eventWidth = ax - ex - tw(amount, size, true) - 8;
          var options = { size: phone ? 10.5 : 9.5, maxW: eventWidth, color: fin ? C.white : C.muted, bcolor: ink, lh: 1.18, measure: true };
          var textHeight = RT(runs, 0, 0, options);
          while (textHeight > row - 5 && options.size > 8) {
            options.size -= 0.25;
            textHeight = RT(runs, 0, 0, options);
          }
          options.measure = false;
          RT(runs, ex, mid - textHeight / 2 + 1, options);
          T(amount, ax, mid - size / 2, { size: size, bold: true, color: hl && !fin ? C.blue : ink, align: "right" });
          if (!phone) checkbox(x + width - 11, mid - 5.5, 11);
        });
      });
      if (!phone) {
        T((D.now15 ? "" : "Последняя сумма указана на момент, когда станут доступны выплаты. ") +
          "Господдержка за год поступает на счёт в следующем году", m, 523, { size: 9.5, color: C.muted, maxW: W });
      }
      foot();
    }

    function firstYear() {
      var y = head("Первый год", "Что сделать и что получить",
        phone ? "" : "Первые шаги, после которых план работает сам", "checklist");
      var F1 = D.fy, Y0 = D.startYear, Y1 = Y0 + 1;
      if (phone) {
        var st = [
          ["Сегодня", "Договор и первый взнос", "Через Госуслуги, около 10 минут", rub(D.first ? D.first + D.monthly : D.monthly)],
          ["Сразу", "Автоплатёж", rub(D.monthly) + " в месяц, можно менять", rub(D.monthly)],
          ["31 дек", "Взнос от 2 000 ₽ в " + Y0 + " году", "Право на господдержку и вычет за год", rub(F1.own0)],
          [String(Y1), "Налоговый вычет", "Заявление в ЛК налогоплательщика", "+ " + rub(F1.ded0)],
          [String(Y1), "Господдержка за " + Y0 + " год", "Придёт на счёт сама", "+ " + rub(F1.gov0)]
        ];
        st.forEach(function (s, i) {
          var row = 116;
          if (i) hr(m, right, y);
          T(s[0], m, y + 16, { size: 12, color: C.blue, bold: true });
          T(s[3], right, y + 12, { size: 18, bold: true, color: C.ink2, align: "right" });
          T(s[1], m, y + 41, { size: 15, bold: true, maxW: W });
          T(s[2], m, y + 66, { size: 12, color: C.muted, maxW: W });
          y += row;
        });
        return;
      }
      var steps = [
        ["Сегодня · " + F1.monthName.toLowerCase() + " " + Y0, C.blue, "Оформить договор и сделать первый взнос", "Через Госуслуги, около 10 минут. Часть данных подставится автоматически", rub(D.first ? D.first + D.monthly : D.monthly), ""],
        ["Сразу", C.blue, "Подключить автоплатёж", rub(D.monthly) + " в месяц, например на следующий день после зарплаты. Взнос можно изменить или поставить на паузу в любой момент", rub(D.monthly), "каждый месяц"],
        ["31 декабря " + Y0, C.warm, "Внести от 2 000 ₽ до конца года", "Взносы " + Y0 + " года дают право на господдержку и налоговый вычет за этот год. По плану за " + Y0 + " год вы внесёте " + rub(F1.own0) + (F1.own0 < 2000 ? ". Добавьте до 2 000 ₽, чтобы получить господдержку" : ""), rub(F1.own0), "за " + Y0 + " год"],
        ["С января " + Y1, C.ink2, "Получить налоговый вычет за " + Y0 + " год", "Заявление в личном кабинете налогоплательщика." + (D.reinvest ? " Верните деньги на счёт, так посчитан ваш план" : ""), "+ " + rub(F1.ded0), ""],
        ["В течение " + Y1 + " года", C.blue, "Господдержка за " + Y0 + " год придёт на счёт", "Делать ничего не нужно, фонд сам передаст сведения. К концу " + Y1 + " года на счёте будет около " + rub(Math.round(F1.endY1 / 100) * 100), "+ " + rub(F1.gov0), ""]
      ];
      if (D.govTo > Y1) steps.push(["Каждый год · 10 лет", C.warm, "Каждый следующий год, пока идёт господдержка", "Господдержка поступает автоматически" + (F1.ded1 ? ", вычет оформляете сами" : ""), "+ " + rub(F1.gov1 + F1.ded1), F1.ded1 ? "господдержка и вычет" : "господдержка"]);
      var row = (541 - y) / steps.length;
      steps.forEach(function (s, i) {
        if (i) hr(m, right, y);
        dot(m + 5, y + row / 2, 4.5, s[1]);
        T(s[0], m + 20, y + row / 2 - 5, { size: 10, bold: true, color: C.ink2 });
        var x = m + 175, w = W - 328;
        var h = TH(s[3], 9.5, w, 1.28);
        var ty = y + (row - 17 - h) / 2;
        T(s[2], x, ty, { size: 11.5, bold: true, maxW: w });
        T(s[3], x, ty + 17, { size: 9.5, color: C.muted, maxW: w, lh: 1.28 });
        T(s[4], right, y + row / 2 - (s[5] ? 15 : 8), { size: fit(s[4], 15, 140, true), bold: true, align: "right", color: C.blue });
        if (s[5]) T(s[5], right, y + row / 2 + 5, { size: 9, color: C.muted, align: "right" });
        y += row;
      });
      foot();
    }

    function scenarios() {
      var y0 = head("Что если", phone ? "Другой взнос" : "Другие суммы и честный диапазон",
        "На счёте " + full + (phone ? "" : " при разном взносе и разной доходности"), "scenarios");
      var y = y0, width = phone ? W : HW;
      var S = D.scen, maxV = Math.max.apply(null, S.map(function (s) { return s.v; }));
      if (!phone) {
        T("Если изменить взнос", m, y, { size: 16, bold: true });
        y += 32;
      }
      T("Взнос в месяц", m, y, { size: 10, color: C.muted });
      T("На счёте", m + width, y, { size: 10, color: C.muted, align: "right" });
      y += phone ? 17 : 28;
      S.forEach(function (s) {
        var row = phone ? 44 : 41, cy = y + (phone ? 12 : 6);
        var label = rub(s.m), result = D.shortRub(s.v) + NB + "₽";
        var bw = width - 186;
        T(label, m, cy, { size: fit(label, 12, 81, true), bold: true, color: s.me ? C.blue : C.ink });
        rr(m + 88, cy + 1, bw, 11, 4, C.card);
        rr(m + 88, cy + 1, Math.max(2, s.v / maxV * bw), 11, 4, s.me ? C.blue : C.sky);
        T(result, m + width, cy - 1, { size: fit(result, 13, 92, true), bold: true, align: "right", color: s.me ? C.blue : C.ink });
        if (s.me) T("Ваш план", m, cy + 16, { size: 9, color: C.blue, bold: true });
        if (!phone) {
          T(s.gTxt, m + width, cy + 18, { size: 9.5, color: C.muted, align: "right" });
        }
        y += row;
      });
      var pr = [["Если добавить к взносу 1 000 ₽ в месяц, " + full + " на счёте будет на ", 0], [rub(D.plus.add), 1], [" больше", 0]].concat(D.plus.sooner ? [[", а " + (D.mil ? "миллион" : "цель") + " наберётся ", 0], [D.plus.sooner, 1]] : []);
      var pl = [["в месяц к взносу дают ", 0], ["+" + rub(D.plus.add), 1], [" " + full, 0]].concat(D.plus.sooner ? [[" и " + (D.mil ? "миллион" : "цель") + " ", 0], [D.plus.sooner, 1]] : []);
      var note = phone ? pl : pr;
      var fs = phone ? 12.5 : 10.5;
      var h = RT(note, 0, 0, { size: fs, maxW: width - 32, measure: true, lh: 1.36 });
      y = phone ? y + 8 : y0 + 234;
      var noteHeight = phone ? h + 62 : Math.max(104, h + 62);
      rr(m, y, width, noteHeight, 16, C.card);
      T("+1 000 ₽", m + 16, y + 11, { size: 24, bold: true, color: C.blue });
      RT(note, m + 16, y + 46, { size: fs, maxW: width - 32, lh: 1.36 });
      var x = phone ? m : X2;
      y = phone ? y + h + 88 : y0;
      y = T("Если доходность будет ниже", x, y, { size: 16, bold: true }) + 5;
      var disclaimerRate = phone ? "Взнос " + rub(D.monthly) + ", " + (D.now15 ? "15 лет" : D.yrs.replace("через ", ""))
        : "Так меняется результат при взносе " + rub(D.monthly);
      y = T("Доход от фонда не гарантирован. " + disclaimerRate, x, y, { size: phone ? 11 : 10, color: C.muted, maxW: width }) + 12;
      var rows = D.yields.map(function (q, i) { return [(q.r * 100) + " % годовых", i === 0 ? "как в вашем плане" : "", q.v]; }).concat([["Без дохода от фонда", "взносы, господдержка" + (D.reinvest ? ", вычет" : ""), D.noInc]]);
      if (!phone) y = y0 + 60;
      var yMax = D.yields[0].v;
      rows.forEach(function (r, i) {
        var row = phone ? 48 : 41, amount = rub(r[2]);
        var bw = width - 224, mid = y + (phone ? row / 2 : 12);
        T(r[0], x, mid - 5, { size: 10, bold: true });
        if (r[1]) T(r[1], x, mid + 11, { size: 8.5, color: C.muted, maxW: 112, lh: 1.15 });
        rr(x + 120, mid - 5, bw, 11, 4, C.card);
        rr(x + 120, mid - 5, Math.max(2, r[2] / yMax * bw), 11, 4, [C.blue, C.sky, C.sky, C.ink2][i]);
        T(amount, x + width, mid - 6, { size: fit(amount, 12, 97, true), bold: true, align: "right", color: i ? C.ink : C.blue });
        y += row;
      });
      if (phone) return;
      y += 10;
      var kTxt = D.kAlt ? [["Господдержка зависит от дохода. При доходе до 80 тыс. ₽ в месяц государство добавляет 1 ₽ на каждый ваш рубль, и " + full + " на счёте было бы около ", 0], [D.shortRub(D.kAlt) + NB + "₽", 1]] : [["Взнос можно увеличить в любой момент, например после повышения зарплаты. Господдержка считается от ваших взносов за год", 0]];
      var kh = RT(kTxt, 0, 0, { size: 11, maxW: HW - 32, measure: true, lh: 1.45 });
      rr(X2, y, HW, noteHeight, 16, C.card);
      RT(kTxt, X2 + 16, y + (noteHeight - kh) / 2, { size: 11, maxW: HW - 32, lh: 1.45 });
      foot();
    }

    function payouts() {
      var y0 = head(phone ? "Выплаты и защита" : D.now15 ? "Выплаты" : "Когда станут доступны выплаты",
        phone ? "Как получать и что защищает" : "Как можно получать деньги",
        phone ? "" : "Форму выплаты выбираете вы. Цифры для суммы " + rub(V), "protection");
      var width = phone ? W : HW, y = y0, box = phone ? 122 : 92;
      rr(m, y, width, box, 16, C.blue);
      T("Ежемесячно 10 лет", m + 16, y + 14, { size: 11, color: C.white });
      var pay = "около " + rub(D.pay10) + " в месяц";
      T(pay, m + 16, y + 33, { size: fit(pay, 22, width - 32, true), bold: true, color: C.white });
      T(phone ? "или от 5 лет, или пожизненно. Без учёта дохода в период выплат" : "Срок выбираете сами, от 5 лет. Остаток наследуется",
        m + 16, y + (phone ? 70 : 65), { size: phone ? 11 : 9.5, color: C.white, maxW: width - 32, lh: 1.35 });
      y += box + 12;
      if (phone) {
        [["До 2,8 млн ₽", " застраховано АСВ"], ["Наследуются", " все средства на счёте"], ["Досрочно", " при дорогостоящем лечении или потере кормильца"], ["Расторжение:", " выкупная сумма, может быть меньше внесённого"]].forEach(function (p, i) {
          if (i) hr(m, right, y);
          var opt = { size: 12, maxW: W, color: C.muted, lh: 1.35, measure: true };
          var lines = [[p[0], 1], [p[1], 0]], height = RT(lines, 0, 0, opt);
          opt.measure = false;
          RT(lines, m, y + (54 - height) / 2, opt);
          y += 54;
        });
        y = T("Частые вопросы", m, y + 14, { size: 18, bold: true }) + 12;
        [["Можно пропустить месяц?", "Да. Для господдержки достаточно от 2 000 ₽ за год"], ["Что если изменится доход?", "Господдержку считают по доходу за каждый год"], ["Есть накопления ОПС?", "Их можно перевести в ПДС и начать не с нуля"]].forEach(function (q) {
          y = T(q[0], m, y, { size: 12.5, bold: true }) + 3;
          y = T(q[1], m, y, { size: 11.5, color: C.muted, maxW: W }) + 14;
        });
        return;
      }

      var pw2 = (HW - 16) / 2;
      [["Ежемесячно 5 лет", "около " + rub(D.pay5), "в месяц. Самый короткий срок"], ["Пожизненно", "Каждый месяц всю жизнь", "Размер рассчитает фонд, когда станут доступны выплаты"]].forEach(function (c, i) {
        var x = m + i * (pw2 + 16);
        T(c[0], x, y, { size: 10, color: C.muted });
        T(c[1], x, y + 16, { size: fit(c[1], 15, pw2, true), bold: true, color: C.ink2 });
        T(c[2], x, y + 38, { size: 9, color: C.muted, maxW: pw2, lh: 1.23 });
      });
      y = T("Суммы без учёта дохода, который фонд продолжит начислять в период выплат",
        m, y + 68, { size: 8.5, color: C.muted, maxW: HW }) + 14;
      y = T("Частые вопросы", m, y, { size: 14, bold: true }) + 7;
      var faq = [["Можно пропустить месяц?", "Да. Обязательных платежей нет. Для господдержки за год достаточно внести от 2 000 ₽"], ["Что если изменится доход?", "Господдержку считают по доходу за каждый год. Взнос можно увеличить или уменьшить"], ["Уже есть пенсионные накопления?", "Накопления ОПС можно перевести в ПДС и начать не с нуля"]];
      faq.forEach(function (q) {
        y = T(q[0], m, y, { size: 10, bold: true }) + 2;
        y = T(q[1], m, y, { size: 9, color: C.muted, maxW: HW, lh: 1.27 }) + 8;
      });
      y = T("Что защищает ваши деньги", X2, y0, { size: 16, bold: true }) + 4;
      var prot = [["Застрахованы до 2,8 млн ₽", "Агентство по страхованию вкладов, вдвое больше, чем по банковским вкладам"], ["Наследуются", "Все средства на счёте, включая господдержку и доход, получат ваши наследники"], ["Доступны в особых случаях", "При дорогостоящем лечении или потере кормильца до 100 % средств, без потери господдержки и дохода"], ["Можно расторгнуть", "Выплачивается выкупная сумма. Она может быть меньше внесённого, особенно в первые годы"]];
      prot.forEach(function (p, i) {
        if (i) hr(X2, right, y);
        T(p[0], X2, y + 13, { size: 12.5, bold: true, color: C.ink2 });
        T(p[1], X2, y + 34, { size: 10.5, color: C.muted, maxW: HW, lh: 1.35 });
        y += 78;
      });
      foot();
    }

    function nextSteps() {
      var y0 = head("Следующий шаг", "Начните в этом году", "", "contract");
      var width = phone ? W : HW, y = y0;
      art("time", m, y, 62);
      T("Успейте до 31 декабря", m + 72, y + 2, { size: 14, bold: true });
      var deadline = "Взносы от 2 000 ₽ в " + D.year + " году дают " + (phone ? "господдержку и вычет за этот год" : "право на господдержку и налоговый вычет за этот год");
      T(deadline, m + 72, y + 24, { size: phone ? 11 : 10, color: C.muted, maxW: width - 72, lh: 1.3 });
      y += 78;
      if (phone) {
        button(m, y, W, 54, "Оформить через Госуслуги", D.contractUrl); y += 54 + 16.5;
        ["Войдите через Госуслуги, данные подставятся", "Проверьте анкету и поставьте согласие", "Первый взнос и автоплатёж"].forEach(function (s, i) {
          dot(m + 12, y + 12, 12, C.card); T(String(i + 1), m + 12, y + 5.8, { size: 11.25, bold: true, align: "center" });
          T(s, m + 33, y + 5, { size: 11.25, color: C.ink2, maxW: W - 33 }); y += 31.5;
        });
        y += 6;
        rr(m, y, W, 46, 12, C.card); T("Открыть расчёт на сайте", G.w / 2, y + 15.5, { size: 12.75, bold: true, color: C.blue, align: "center" });
        if (window.__PDF_QR) doc.link(m, y, W, 46, { url: window.__PDF_QR.url });
        y += 46 + 12;
        T("8 800 700 75 50 · бесплатно по России", G.w / 2, y, { size: 11.25, color: C.muted, align: "center" });
        y += 26;
        var fam = [["Перешлите план близким.", 1], [" У каждого взрослого своя господдержка до 36 000 ₽ в год", 0]];
        var fh = RT(fam, 0, 0, { size: 11.25, maxW: W - 30, measure: true, lh: 1.42 }) + 27;
        rrS(m, y, W, fh, 15, C.line, 0.8); RT(fam, m + 15, y + 13.5, { size: 11.25, maxW: W - 30, lh: 1.42 });
        var legalSize = 9.5;
        while (legalSize > 8 && TH(disclaimer, legalSize, W, 1.32) > G.h - y - fh - 36) legalSize -= 0.25;
        var dH = TH(disclaimer, legalSize, W, 1.32);
        T(disclaimer, m, G.h - 18 - dH, { size: legalSize, color: C.muted, maxW: W, lh: 1.32 });
        return;
      }
      button(m, y, HW, 17 * MM, "Оформить через Госуслуги", D.contractUrl, "кнопка активна, около 10 минут"); y += 17 * MM + 5 * MM;
      ["Войдите через Госуслуги, часть данных подставится сама", "Проверьте анкету и поставьте согласие", "Сделайте первый взнос и подключите автоплатёж"].forEach(function (s, i) {
        dot(m + 10, y + 10, 10, C.card); T(String(i + 1), m + 10, y + 4.5, { size: 9.5, bold: true, align: "center" });
        T(s, m + 28, y + 4, { size: 10, color: C.ink2, maxW: HW - 28 }); y += 32;
      });
      y += 3 * MM;
      var fam = [["Покажите план близким.", 1], [" Открыть ПДС может каждый взрослый, и у каждого своя господдержка до 36 000 ₽ в год", 0]];
      var fh2 = RT(fam, 0, 0, { size: 9.5, maxW: HW - 12 * MM, measure: true, lh: 1.42 }) + 10 * MM;
      rrS(m, y, HW, fh2, 5 * MM, C.line, 0.8); RT(fam, m + 6 * MM, y + 5 * MM, { size: 9.5, maxW: HW - 12 * MM, lh: 1.42 });
      y = y0;
      var qh2 = 46 * MM; rr(X2, y, HW, qh2, 5 * MM, C.card);
      rr(X2 + 5 * MM, y + 5 * MM, 36 * MM, 36 * MM, 2 * MM, C.white); qr(X2 + 5 * MM + 9, y + 5 * MM + 9, 36 * MM - 18);
      var qtx2 = X2 + 46 * MM, qtw2 = X2 + HW - 5 * MM - qtx2;
      var yy7 = T("Расчёт на телефоне", qtx2, y + 7 * MM, { size: 12.5, bold: true });
      yy7 = T("Наведите камеру на код: откроется страница с калькулятором. Можно поменять взнос и посмотреть другие варианты", qtx2, yy7 + 4, { size: 9, color: C.muted, maxW: qtw2, lh: 1.42 });
      yy7 = T("8 800 700 75 50", qtx2, yy7 + 8, { size: 12, bold: true });
      T("звонок по России бесплатный", qtx2, yy7 + 1, { size: 9, color: C.muted });
      y += qh2 + 7 * MM;
      T(disclaimer, X2, y, { size: 9.25, color: C.muted, maxW: HW, lh: 1.35 });
      foot();
    }

    fill(C.white); doc.rect(0, 0, G.w, G.h, "F");
    cover();
    sources();
    if (phone) dates();
    roadmap();
    firstYear();
    scenarios();
    payouts();
    nextSteps();
    return doc.output("blob");
  }
})();
