/* Client-ready personal PDS plan.
   The PDF follows the landing design language: open editorial layout, large
   figures, one chart, one composition rail and one action panel. */
(() => {
  "use strict";

  const C = {
    ink: "#1C1F35",
    blue: "#0051FF",
    navy: "#283069",
    paper: "#F4F5FF",
    white: "#FFFFFF",
    gray: "#7D7D7D",
    gray2: "#BEBEBE",
    fill3: "#EBECF7",
    line: "#D9DBE8",
    sky: "#67A9FF",
    pale: "#94E6FF",
    orange: "#FF7D4A"
  };
  const issuer = "АО «НПФ ГАЗФОНД пенсионные накопления»";
  const TOTAL_PAGES = 7;

  window.buildPlanPdf = async function buildPlanPdf(D) {
    if (!D.img.logo) throw new Error("Не загружен фирменный логотип");

    const introNode = document.querySelector("[data-plan-intro]");
    const notes = Array.from(document.querySelectorAll("[data-plan-note]"), node => ({
      title: node.querySelector("h3").textContent,
      body: node.querySelector("p").textContent,
      source: node.querySelector("a").textContent,
      url: node.querySelector("a").href
    }));
    if (!introNode || notes.length !== 6) throw new Error("Не загружены условия расчёта");

    const w = 595.28;
    const h = 841.89;
    const m = 46;
    const contentW = w - 2 * m;
    const footerY = h - 36;
    const doc = new window.jspdf.jsPDF({
      unit: "pt",
      format: [w, h],
      orientation: "portrait",
      compress: true
    });

    for (const [weight, styleName] of [[500, "normal"], [700, "bold"]]) {
      const file = "Inter-" + weight + ".ttf";
      doc.addFileToVFS(file, window["__PDF_FONT_" + weight]);
      doc.addFont(file, "Inter", styleName);
    }
    doc.setProperties({
      title: "Личный план долгосрочных сбережений",
      subject: D.dateTxt,
      author: issuer,
      creator: "Калькулятор ПДС · v17"
    });
    doc.setLanguage("ru-RU");

    let pageNo = 1;

    function fill(color) { doc.setFillColor(color); }
    function stroke(color) { doc.setDrawColor(color); }
    function font(size, bold = false) {
      doc.setFont("Inter", bold ? "bold" : "normal");
      doc.setFontSize(size);
    }
    function clean(value) {
      return String(value == null ? "" : value)
        .replace(/\u00a0/g, " ")
        .replace(/[\u2010-\u2015]/g, "-");
    }
    function wrapped(value, size, bold, maxW) {
      font(size, bold);
      return doc.splitTextToSize(clean(value), maxW);
    }
    function write(value, x, top, maxW, size = 11, bold = false, color = C.ink, leading = 1.34, options) {
      const lines = wrapped(value, size, bold, maxW);
      const step = size * leading;
      doc.setTextColor(color);
      lines.forEach((line, i) => doc.text(line, x, top + size + i * step, options));
      return top + lines.length * step;
    }
    function writeRight(value, x, baseline, size = 11, bold = false, color = C.ink) {
      font(size, bold);
      doc.setTextColor(color);
      doc.text(clean(value), x, baseline, { align: "right" });
    }
    function writeCenter(value, x, baseline, size = 11, bold = false, color = C.ink) {
      font(size, bold);
      doc.setTextColor(color);
      doc.text(clean(value), x, baseline, { align: "center" });
    }
    function rule(y, x = m, width = contentW, color = C.line, thickness = 0.7) {
      stroke(color);
      doc.setLineWidth(thickness);
      doc.line(x, y, x + width, y);
    }
    function background(color = C.paper) {
      fill(color);
      doc.rect(0, 0, w, h, "F");
    }
    function documentHeader(title) {
      write(title, m, 47, contentW, 27, false, C.ink, 1.12);
      rule(96);
    }
    function nextPage(title) {
      doc.addPage([w, h], "portrait");
      pageNo += 1;
      background();
      documentHeader(title);
    }
    function footer(n, onBlue = false) {
      doc.setPage(n);
      const color = onBlue ? C.pale : C.gray;
      if (!onBlue) rule(footerY - 9);
      write(issuer + " · лицензия Банка России № 430", m, footerY, contentW - 70, 8.2, false, color, 1);
      writeRight(n + " / " + TOTAL_PAGES, w - m, footerY + 9, 8.5, true, onBlue ? C.white : C.navy);
    }
    function fitValue(value, maxW, start = 42, min = 18) {
      let size = start;
      font(size, true);
      while (doc.getTextWidth(clean(value)) > maxW && size > min) {
        size -= 1;
        font(size, true);
      }
      return size;
    }
    function link(label, url, x, top, maxW, size = 9.2, color = C.blue) {
      const end = write(label, x, top, maxW, size, true, color, 1.2);
      doc.link(x, top, maxW, Math.max(15, end - top + 2), { url });
      return end;
    }
    function compactRub(value) {
      const abs = Math.abs(value);
      if (abs >= 1000000) {
        const number = (value / 1000000).toFixed(abs >= 10000000 ? 0 : 1).replace(".", ",").replace(",0", "");
        return number + " млн ₽";
      }
      if (abs >= 1000) return Math.round(value / 1000) + " тыс. ₽";
      return D.rub(value);
    }
    function openStat(x, y, bw, label, value, detail, accent = C.navy, valueStart = 30) {
      write(label, x, y, bw, 9.5, false, C.gray, 1.2);
      const valueSize = fitValue(value, bw, valueStart, 16);
      write(value, x, y + 24, bw, valueSize, true, accent, 1.05);
      if (detail) write(detail, x, y + 24 + valueSize + 10, bw, 9.3, false, C.gray, 1.25);
    }
    function valueRow(y, label, value, color, footnote) {
      fill(color);
      doc.circle(m + 5, y + 22, 4, "F");
      write(label + (footnote ? " [" + footnote + "]" : ""), m + 18, y + 11, 300, 11, false, C.ink, 1.2);
      writeRight(value, w - m, y + 28, 14, true, C.navy);
      rule(y + 48);
    }
    function drawQr(x, y, side) {
      const qr = window.__PDF_QR;
      if (!qr) return false;
      fill(C.white);
      doc.rect(x, y, side, side, "F");
      const unit = side / (qr.rows.length + 8);
      const pad = unit * 4;
      fill(C.ink);
      qr.rows.forEach((row, ry) => Array.from(row).forEach((cell, rx) => {
        if (cell === "1") doc.rect(x + pad + rx * unit, y + pad + ry * unit, unit + 0.04, unit + 0.04, "F");
      }));
      return true;
    }

    /* 1. Cover: landing hero translated to print, without decorative imagery. */
    background(C.blue);
    const logoH = 52;
    doc.addImage(D.img.logo, "PNG", m, 40, logoH * 117 / 76, logoH);
    writeRight(D.dateTxt, w - m, 64, 10, false, C.white);
    write("Личный план долгосрочных сбережений", m, 153, contentW, 17, false, C.white, 1.2);
    write("Цель", m, 212, contentW, 33, false, C.white, 1.05);
    const targetSize = fitValue(D.rub(D.target), contentW, 58, 34);
    write(D.rub(D.target), m, 255, contentW, targetSize, true, C.white, 1.02);
    const reach = D.g
      ? "По расчёту цель будет на счёте " + D.gIn + ", в " + D.gYear + " году."
      : "При выбранных параметрах цель не достигается за 40 лет.";
    write(reach, m, 344, 440, 16, false, C.pale, 1.32);

    const railY = 575;
    stroke(C.sky);
    doc.setLineWidth(0.8);
    doc.line(m, railY, w - m, railY);
    const railW = contentW / 3;
    const coverStats = [
      ["Ежемесячный взнос", D.rub(D.monthly)],
      ["Стартовый взнос", D.rub(D.first)],
      ["К " + D.payYear + " году", D.rub(D.V)]
    ];
    coverStats.forEach((item, i) => {
      const x = m + i * railW;
      if (i) doc.line(x, railY + 18, x, railY + 119);
      write(item[0], x + (i ? 18 : 0), railY + 24, railW - 24, 9.5, false, C.pale, 1.2);
      const valueSize = fitValue(item[1], railW - 24, 22, 15);
      write(item[1], x + (i ? 18 : 0), railY + 55, railW - 24, valueSize, true, C.white, 1.05);
    });
    write(D.paramsTxt, m, 731, contentW, 9.6, false, C.pale, 1.3);

    /* 2. Result and a single continuous chart, matching the calculator. */
    nextPage("Ваш результат");
    const half = (contentW - 28) / 2;
    openStat(m, 126, half, "Цель будет на счёте", D.g ? D.gIn : "не достигнута", D.g ? D.gYear + " год" : "горизонт расчёта - 40 лет", C.blue, 28);
    openStat(m + half + 28, 126, half, "Основание для выплат", D.now15 ? "через 15 лет" : D.payYear + " год", D.now15 ? "срок участия в программе" : "по возрасту или сроку", C.navy, 28);
    rule(230);

    write("Как растут сбережения", m, 255, contentW, 16, false, C.ink);
    write("Синяя линия - расчётный счёт ПДС; серая - сумма личных взносов.", m, 283, contentW, 9.5, false, C.gray);
    const cx = m + 49;
    const cy = 326;
    const cw = contentW - 55;
    const ch = 306;
    const values = D.years.map(row => Math.max(0, row.v));
    const contribValues = D.years.map(row => Math.max(0, row.contrib == null ? 0 : row.contrib));
    const scaleMax = Math.max(D.target, D.V, ...values, 1);
    stroke(C.line);
    doc.setLineWidth(0.6);
    for (let i = 0; i <= 4; i++) {
      const gy = cy + ch - ch * i / 4;
      doc.line(cx, gy, cx + cw, gy);
      writeRight(compactRub(scaleMax * i / 4), cx - 8, gy + 3, 7.8, false, C.gray);
    }
    const points = values.map((value, i) => ({
      x: cx + (D.years.length === 1 ? 0 : cw * i / (D.years.length - 1)),
      y: cy + ch - ch * value / scaleMax
    }));
    const contribPoints = contribValues.map((value, i) => ({
      x: cx + (D.years.length === 1 ? 0 : cw * i / (D.years.length - 1)),
      y: cy + ch - ch * value / scaleMax
    }));
    stroke(C.gray2);
    doc.setLineWidth(1.4);
    doc.setLineDashPattern([5, 4], 0);
    contribPoints.forEach((point, i) => { if (i) doc.line(contribPoints[i - 1].x, contribPoints[i - 1].y, point.x, point.y); });
    doc.setLineDashPattern([], 0);
    stroke(C.blue);
    doc.setLineWidth(2.8);
    points.forEach((point, i) => {
      if (i) doc.line(points[i - 1].x, points[i - 1].y, point.x, point.y);
      fill(C.blue);
      doc.circle(point.x, point.y, 2.3, "F");
    });
    const targetY = cy + ch - ch * Math.min(1, D.target / scaleMax);
    stroke(C.ink);
    doc.setLineWidth(0.9);
    doc.setLineDashPattern([3, 3], 0);
    doc.line(cx, targetY, cx + cw, targetY);
    doc.setLineDashPattern([], 0);
    write("Цель " + compactRub(D.target), cx + 7, Math.max(cy - 14, targetY - 18), 130, 8.5, true, C.ink);
    const tickEvery = Math.max(1, Math.ceil(D.years.length / 6));
    D.years.forEach((row, i) => {
      if (i % tickEvery === 0 || i === D.years.length - 1) writeCenter(String(row.y), points[i].x, cy + ch + 20, 7.8, false, C.gray);
    });
    write("Расчёт предварительный. Доходность 10 % годовых принята только для примера [2].", m, 689, contentW, 9.5, false, C.gray);

    /* 3. Composition: one rail and open rows, as on the landing. */
    nextPage("Из чего складывается результат");
    const goalSnap = D.hg || D.hp;
    openStat(m, 126, contentW, "К концу выбранного срока", D.rub(D.V), D.payYear + " год", C.navy, 46);
    rule(235);
    write("К моменту достижения цели", m, 263, contentW, 12, false, C.gray);
    write(D.g ? D.rub(goalSnap.value) : "Цель не достигнута", m, 292, contentW, fitValue(D.g ? D.rub(goalSnap.value) : "Цель не достигнута", contentW, 34, 21), true, C.blue, 1.05);
    const addValue = Math.max(0, goalSnap.value - goalSnap.contrib);
    write("+" + D.rub(addValue) + " по расчёту", m, 350, contentW, 18, false, C.navy);

    const composition = [
      ["Личные взносы", goalSnap.contrib, C.navy, ""],
      ["Господдержка", goalSnap.cofin, C.blue, "1"],
      ["Налоговый вычет", goalSnap.ded, C.sky, "3"],
      ["Расчётный доход", goalSnap.inc, C.pale, "2"]
    ];
    const barY = 401;
    let barX = m;
    const total = Math.max(1, goalSnap.value);
    composition.forEach(item => {
      const part = contentW * Math.max(0, item[1]) / total;
      if (part > 0) {
        fill(item[2]);
        doc.rect(barX, barY, part, 30, "F");
        barX += part;
      }
    });
    composition.forEach((item, i) => valueRow(463 + i * 61, item[0], D.rub(item[1]), item[2], item[3]));
    write(D.reinvest
      ? "В расчёте возврат НДФЛ оформляется через ФНС и затем самостоятельно вносится на счёт."
      : "Возврат НДФЛ показан справочно и не включён в сумму накоплений.",
      m, 718, contentW, 9.5, false, C.gray, 1.3);

    /* 4. Scenario table instead of a card grid. */
    nextPage("Как параметры меняют результат");
    write("Сравнение при том же возрасте, доходе и сроке накопления.", m, 119, contentW, 10.5, false, C.gray);
    write("Ежемесячный взнос", m, 164, 150, 9.2, true, C.gray);
    write("К " + D.payYear + " году", m + 190, 164, 150, 9.2, true, C.gray);
    writeRight("Цель", w - m, 173, 9.2, true, C.gray);
    rule(190);
    const rowH = 58;
    D.scen.forEach((scenario, i) => {
      const y = 191 + i * rowH;
      if (scenario.me) {
        fill(C.fill3);
        doc.rect(m, y, contentW, rowH - 1, "F");
        fill(C.blue);
        doc.rect(m, y, 4, rowH - 1, "F");
      }
      write(D.rub(scenario.m) + " в месяц", m + 14, y + 15, 170, 11, scenario.me, scenario.me ? C.blue : C.ink);
      write(D.rub(scenario.v), m + 190, y + 15, 155, 12, true, C.navy);
      writeRight(scenario.gTxt, w - m - 12, y + 31, 9.2, false, C.gray);
      rule(y + rowH - 1);
    });

    const yieldTop = 191 + D.scen.length * rowH + 35;
    write("Если меняется расчётная доходность [2]", m, yieldTop, contentW, 15, false, C.ink);
    D.yields.forEach((scenario, i) => {
      const y = yieldTop + 39 + i * 48;
      write(Math.round(scenario.r * 100) + " % годовых", m, y, 180, 11, false, C.ink);
      writeRight(D.rub(scenario.v), w - m, y + 11, 14, true, C.navy);
      rule(y + 27);
    });
    const plusText = "+1 000 ₽ в месяц даст примерно +" + D.rub(Math.max(0, D.plus.add)) +
      (D.plus.sooner ? " и приблизит цель " + D.plus.sooner : ".");
    write(plusText, m, Math.min(715, yieldTop + 207), contentW, 12, true, C.blue, 1.3);
    write("Это сценарии, а не обещание результата: фактический доход может быть выше или ниже.", m, 754, contentW, 9.2, false, C.gray);

    /* 5. First year and one strong action panel. */
    nextPage("Что сделать сейчас");
    write("Первый год плана", m, 119, contentW, 15, false, C.ink);
    const rail2Y = 157;
    const rail2W = contentW / 3;
    const firstYear = [
      ["Личные взносы", D.rub(D.fy.own0), "с текущего месяца"],
      ["Господдержка [1]", D.rub(D.fy.gov0), "зачисляется позже"],
      ["Возврат НДФЛ [3]", D.rub(D.reinvest ? D.fy.ded0 : 0), D.reinvest ? "при повторном внесении" : "не включён"]
    ];
    rule(rail2Y);
    firstYear.forEach((item, i) => {
      const x = m + i * rail2W;
      if (i) {
        stroke(C.line);
        doc.setLineWidth(0.7);
        doc.line(x, rail2Y + 17, x, rail2Y + 115);
      }
      write(item[0], x + (i ? 16 : 0), rail2Y + 18, rail2W - 22, 9.2, false, C.gray);
      write(item[1], x + (i ? 16 : 0), rail2Y + 48, rail2W - 22, fitValue(item[1], rail2W - 22, 18, 13), true, C.navy);
      write(item[2], x + (i ? 16 : 0), rail2Y + 83, rail2W - 22, 8.5, false, C.gray);
    });
    rule(rail2Y + 131);

    write("Ориентир при выплатах 10 лет", m, 319, 260, 10, false, C.gray);
    write(D.rub(D.pay10) + " в месяц", m, 347, 320, fitValue(D.rub(D.pay10) + " в месяц", 320, 29, 18), true, C.navy);
    write(D.now15
      ? "Возрастное основание уже выполнено. В расчёте сохранён выбранный срок для сравнения."
      : "По введённым параметрам основание для выплат ожидается в " + D.payYear + " году [4].",
      m, 395, contentW, 9.4, false, C.gray, 1.3);

    const actionY = 451;
    const actionH = 258;
    fill(C.blue);
    doc.roundedRect(m, actionY, contentW, actionH, 20, 20, "F");
    const qrSide = 112;
    drawQr(m + 24, actionY + 30, qrSide);
    const actionX = m + 160;
    const actionW = contentW - 184;
    write("Проверьте условия и оформите договор", actionX, actionY + 30, actionW, 20, false, C.white, 1.18);
    write("Перед заключением договора ознакомьтесь с правилами фонда и условиями выплат [4, 6].", actionX, actionY + 92, actionW, 9.8, false, C.pale, 1.3);
    link("million.gazfond-pn.com/v17", window.__PDF_QR ? window.__PDF_QR.url : D.contractUrl, actionX, actionY + 149, actionW, 9.5, C.white);
    fill(C.white);
    doc.roundedRect(actionX, actionY + 184, actionW, 42, 10, 10, "F");
    writeCenter("Оформить через Госуслуги", actionX + actionW / 2, actionY + 210, 10.5, true, C.blue);
    doc.link(actionX, actionY + 184, actionW, 42, { url: D.contractUrl });
    write("Вопросы: 8 800 700-85-85 · звонок по России бесплатный.", m, 731, contentW, 9.5, false, C.gray);
    write("Расчёт примерный, не оферта; доходность не гарантируется.", m, 753, contentW, 9.5, true, C.ink);

    function legalHeight(note, bodySize) {
      const bodyLines = wrapped(note.body, bodySize, false, contentW - 62).length;
      const titleLines = wrapped(note.title.replace(/^\d+\.\s*/, ""), 11.5, false, contentW - 62).length;
      return 36 + titleLines * 14 + bodyLines * bodySize * 1.32 + 25;
    }
    function legalRow(note, index, y, rowH, bodySize) {
      const number = String(index + 1).padStart(2, "0");
      write(number, m, y + 4, 42, 24, true, C.blue, 1);
      const x = m + 62;
      const title = note.title.replace(/^\d+\.\s*/, "");
      const titleEnd = write(title, x, y + 4, contentW - 62, 11.5, false, C.ink, 1.22);
      const bodyEnd = write(note.body, x, titleEnd + 10, contentW - 62, bodySize, false, C.ink, 1.32);
      link(note.source, note.url, x, Math.min(y + rowH - 23, bodyEnd + 9), contentW - 62, 8.8);
      rule(y + rowH);
    }
    function legalPage(title, subset, offset, intro) {
      nextPage(title);
      let startY = 119;
      if (intro) startY = write(intro, m, startY, contentW, 9.4, false, C.gray, 1.32) + 23;
      const available = footerY - 24 - startY;
      let bodySize = 10;
      let heights = subset.map(note => legalHeight(note, bodySize));
      while (heights.reduce((a, b) => a + b, 0) > available && bodySize > 9.2) {
        bodySize -= 0.2;
        heights = subset.map(note => legalHeight(note, bodySize));
      }
      const required = heights.reduce((a, b) => a + b, 0);
      if (required > available + 0.5) throw new Error("Юридический текст не помещается в безопасную область PDF");
      const extra = Math.max(0, available - required);
      heights = heights.map(height => height + extra / heights.length);
      let y = startY;
      subset.forEach((note, i) => {
        legalRow(note, offset + i, y, heights[i], bodySize);
        y += heights[i];
      });
    }

    legalPage("Условия расчёта", notes.slice(0, 3), 0, introNode.textContent);
    legalPage("Условия расчёта · продолжение", notes.slice(3), 3, "");

    const actualPages = doc.getNumberOfPages();
    if (actualPages !== TOTAL_PAGES) throw new Error("Некорректное число страниц PDF: " + actualPages);
    for (let n = 1; n <= actualPages; n++) footer(n, n === 1);
    return doc.output("blob");
  };
})();
