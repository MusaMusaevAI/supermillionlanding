/* Client-ready personal PDS plan.
   Four landscape pages continue the landing design system and put the
   customer's goal, contribution, timing and next action on page one. */
(() => {
  "use strict";

  const C = {
    ink: "#1C1F35", blue: "#0051FF", navy: "#283069",
    paper: "#F4F5FF", white: "#FFFFFF", gray: "#7D7D7D",
    gray2: "#BEBEBE", fill3: "#EBECF7", line: "#EBECF7",
    sky: "#67A9FF", pale: "#94E6FF", orange: "#FF7D4A"
  };
  const issuer = "АО «НПФ ГАЗФОНД пенсионные накопления»";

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

    const w = 841.89, h = 595.28, m = 40, contentW = w - 2 * m, footerY = h - 24;
    const monthNames = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
    const monthNamesPrep = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
    const goalMonthIndex = D.g ? (D.startMonth + D.g - 1) % 12 : null;
    const goalDateShort = D.g ? monthNames[goalMonthIndex] + " " + D.gYear : null;
    const doc = new window.jspdf.jsPDF({ unit: "pt", format: [w, h], orientation: "landscape", compress: true });
    for (const [weight, styleName] of [[500, "normal"], [700, "bold"]]) {
      const file = "Inter-" + weight + ".ttf";
      doc.addFileToVFS(file, window["__PDF_FONT_" + weight]);
      doc.addFont(file, "Inter", styleName);
      const displayFile = "InterDisplay-" + weight + ".ttf";
      doc.addFileToVFS(displayFile, window["__PDF_DISPLAY_" + weight]);
      doc.addFont(displayFile, "InterDisplay", styleName);
    }
    doc.setProperties({ title: "Личный план долгосрочных сбережений", subject: D.dateTxt, author: issuer, creator: "Калькулятор ПДС · v17" });
    doc.setLanguage("ru-RU");

    function fill(color) { doc.setFillColor(color); }
    function stroke(color) { doc.setDrawColor(color); }
    function font(size, bold = false) { doc.setFont("Inter", bold ? "bold" : "normal"); doc.setFontSize(size); }
    function displayFont(size, bold = false) { doc.setFont("InterDisplay", bold ? "bold" : "normal"); doc.setFontSize(size); }
    function clean(value) { return String(value == null ? "" : value).replace(/\u00a0/g, " ").replace(/[\u2010-\u2015]/g, "-"); }
    function wrapped(value, size, bold, maxW) { font(size, bold); return doc.splitTextToSize(clean(value), maxW); }
    function write(value, x, top, maxW, size = 11, bold = false, color = C.ink, leading = 1.3, options) {
      const lines = wrapped(value, size, bold, maxW), step = size * leading;
      doc.setTextColor(color);
      lines.forEach((line, i) => doc.text(line, x, top + size + i * step, options));
      return top + lines.length * step;
    }
    function displayWrite(value, x, top, maxW, size = 11, bold = false, color = C.ink, leading = 1.3, options) {
      displayFont(size, bold);
      const lines = doc.splitTextToSize(clean(value), maxW), step = size * leading;
      doc.setTextColor(color);
      lines.forEach((line, i) => doc.text(line, x, top + size + i * step, options));
      return top + lines.length * step;
    }
    function writeRight(value, x, baseline, size = 11, bold = false, color = C.ink) { font(size, bold); doc.setTextColor(color); doc.text(clean(value), x, baseline, { align: "right" }); }
    function writeCenter(value, x, baseline, size = 11, bold = false, color = C.ink) { font(size, bold); doc.setTextColor(color); doc.text(clean(value), x, baseline, { align: "center" }); }
    function rule(y, x = m, width = contentW, color = C.line, thickness = 0.7) { stroke(color); doc.setLineWidth(thickness); doc.line(x, y, x + width, y); }
    function background() { fill(C.paper); doc.rect(0, 0, w, h, "F"); }
    function card(x, y, width, height, color = C.white, radius = 16) { fill(color); doc.roundedRect(x, y, width, height, radius, radius, "F"); }
    function fitValue(value, maxW, start = 36, min = 16) {
      let size = start; displayFont(size, true);
      while (doc.getTextWidth(clean(value)) > maxW && size > min) { size -= 1; displayFont(size, true); }
      return size;
    }
    function link(label, url, x, top, maxW, size = 9, color = C.blue, bold = true) {
      const end = write(label, x, top, maxW, size, bold, color, 1.18);
      doc.link(x, top, maxW, Math.max(14, end - top + 2), { url });
      return end;
    }
    function footLabel(label, footnote, x, baseline, size = 9.5, bold = false, color = C.gray) {
      font(size, bold); doc.setTextColor(color); const value = clean(label); doc.text(value, x, baseline);
      if (footnote) { const dx = doc.getTextWidth(value) + 1.5; font(6.8, true); doc.text(String(footnote), x + dx, baseline - 5.2); }
    }
    function compactRub(value) {
      const abs = Math.abs(value);
      if (abs >= 1000000) { const number = (value / 1000000).toFixed(abs >= 10000000 ? 0 : 1).replace(".", ",").replace(",0", ""); return number + " млн ₽"; }
      if (abs >= 1000) return Math.round(value / 1000) + " тыс. ₽";
      return D.rub(value);
    }
    function drawQr(x, y, side) {
      const qr = window.__PDF_QR; if (!qr) return false;
      fill(C.white); doc.rect(x, y, side, side, "F");
      const unit = side / (qr.rows.length + 8), pad = unit * 4; fill(C.ink);
      qr.rows.forEach((row, ry) => Array.from(row).forEach((cell, rx) => { if (cell === "1") doc.rect(x + pad + rx * unit, y + pad + ry * unit, unit + 0.04, unit + 0.04, "F"); }));
      return true;
    }
    function pageTitle(title, kicker) { write(kicker || "Личный план ПДС", m, 17, contentW, 8.8, true, C.blue, 1); displayWrite(title, m, 34, contentW, 25, false, C.ink, 1.08); rule(73); }
    function nextPage(title, kicker) { doc.addPage([w, h], "landscape"); background(); pageTitle(title, kicker); }
    function footer(page, total) {
      doc.setPage(page); rule(footerY - 11);
      write(issuer + " · лицензия Банка России № 430", m, footerY - 5, contentW - 70, 7.6, false, C.gray, 1);
      writeRight(page + " / " + total, w - m, footerY + 3, 7.8, true, C.navy);
    }

    /* Page 1. A light, action-oriented personal plan. */
    background(); fill(C.blue); doc.rect(0, 0, w, 84, "F");
    const logoH = 42, logoW = logoH * (D.img.logoRatio || 117 / 76);
    doc.addImage(D.img.logo, "PNG", m, 20, logoW, logoH);
    displayWrite("Личный план ПДС", m + 130, 22, 330, 18, false, C.white, 1.1);
    write("Программа долгосрочных сбережений", m + 130, 47, 330, 9.3, false, C.pale, 1.1);
    writeRight(D.dateTxt, w - m, 46, 9.2, false, C.white);

    const mainX = m, mainY = 108, mainW = 494, mainH = 226;
    card(mainX, mainY, mainW, mainH);
    write("ВАША ЦЕЛЬ", mainX + 22, mainY + 18, mainW - 44, 8.8, true, C.blue, 1);
    displayWrite(D.rub(D.target), mainX + 22, mainY + 43, mainW - 44, fitValue(D.rub(D.target), mainW - 44, 43, 28), true, C.navy, 1.02);
    const reachText = D.g ? "По расчёту цель будет на счёте в " + monthNamesPrep[goalMonthIndex] + " " + D.gYear + " года — " + D.gIn : "При выбранных параметрах цель не достигается в пределах 40 лет";
    write(reachText, mainX + 22, mainY + 96, mainW - 44, 11.3, false, C.gray, 1.28);
    rule(mainY + 137, mainX + 22, mainW - 44);
    const statW = (mainW - 60) / 2;
    write("ЕЖЕМЕСЯЧНЫЙ ВЗНОС", mainX + 22, mainY + 154, statW, 8.3, true, C.gray, 1);
    displayWrite(D.rub(D.monthly), mainX + 22, mainY + 176, statW, 23, true, C.navy, 1.05);
    write("РАСЧЁТНАЯ ДАТА ЦЕЛИ", mainX + 38 + statW, mainY + 154, statW, 8.3, true, C.gray, 1);
    displayWrite(D.g ? goalDateShort : "позже 40 лет", mainX + 38 + statW, mainY + 176, statW, D.g ? 19 : 23, true, D.g ? C.blue : C.gray, 1.05);

    const actionX = 558, actionY = mainY, actionW = w - m - actionX, actionH = mainH;
    card(actionX, actionY, actionW, actionH, C.blue);
    displayWrite("Оформите договор онлайн", actionX + 18, actionY + 18, actionW - 36, 15.2, false, C.white, 1.12);
    write("Проверьте условия программы", actionX + 18, actionY + 43, actionW - 36, 8.6, false, C.pale, 1.16);
    const qrSide = 66; drawQr(actionX + 18, actionY + 75, qrSide);
    write("QR откроет этот план в калькуляторе", actionX + 100, actionY + 77, actionW - 118, 8.2, false, C.pale, 1.2);
    link("Открыть /v17/", window.__PDF_QR ? window.__PDF_QR.url : D.contractUrl, actionX + 100, actionY + 116, actionW - 118, 8.6, C.white);
    fill(C.white); doc.roundedRect(actionX + 18, actionY + 165, actionW - 36, 42, 12, 12, "F");
    writeCenter("Оформить через Госуслуги", actionX + actionW / 2, actionY + 191, 10.2, true, C.blue);
    doc.link(actionX + 18, actionY + 165, actionW - 36, 42, { url: D.contractUrl });

    const accessY = 354, accessH = 117; card(m, accessY, contentW, accessH);
    const splitX = 548;
    write("ДОСТУП К ВЫПЛАТАМ", m + 22, accessY + 17, 450, 8.3, true, C.gray, 1);
    const accessValue = D.now15 ? "основание уже возникло" : D.payYear + " год";
    displayWrite(accessValue, m + 22, accessY + 39, 430, 19, true, C.navy, 1.05);
    write(D.now15 ? "Для сравнения сохранён выбранный 15-летний горизонт." : "Ориентир - " + D.yrs + ".", m + 22, accessY + 66, 430, 9.5, false, C.gray, 1.2);
    write("Достижение цели по расчёту не означает право снять всю сумму. Условия выплат указаны на стр. 4.", m + 22, accessY + 87, 455, 9.2, true, C.ink, 1.18);
    stroke(C.line); doc.setLineWidth(0.7); doc.line(splitX, accessY + 17, splitX, accessY + accessH - 17);
    write("ОРИЕНТИР К ГОРИЗОНТУ ВЫПЛАТ", splitX + 20, accessY + 17, w - m - splitX - 40, 8.3, true, C.gray, 1);
    displayWrite(D.rub(D.V), splitX + 20, accessY + 43, w - m - splitX - 40, fitValue(D.rub(D.V), w - m - splitX - 40, 20, 14), true, C.navy, 1.05);
    write("Расчётная сумма, не обещание дохода", splitX + 20, accessY + 73, w - m - splitX - 40, 8.6, false, C.gray, 1.2);
    write(D.paramsTxt, m, 491, contentW, 8.8, false, C.gray, 1.22);
    write("Расчёт предварительный и не является публичной офертой.", m, 529, contentW, 8.8, true, C.ink, 1.15);

    /* Page 2. One trajectory and the composition at the target moment. */
    nextPage("Как растёт ваш план");
    const statusGap = 12, statusW = (contentW - statusGap) / 2;
    card(m, 88, statusW, 66); card(m + statusW + statusGap, 88, statusW, 66);
    write("ЦЕЛЬ ПО РАСЧЁТУ", m + 16, 102, statusW - 32, 8.2, true, C.gray, 1);
    write(D.g ? D.gIn + " · " + goalDateShort : "не достигается за 40 лет", m + 16, 121, statusW - 32, 15.5, true, D.g ? C.blue : C.gray, 1.05);
    write("ОСНОВАНИЕ ДЛЯ ВЫПЛАТ", m + statusW + statusGap + 16, 102, statusW - 32, 8.2, true, C.gray, 1);
    write(D.now15 ? "уже возникло" : D.payYear + " год · " + D.yrs, m + statusW + statusGap + 16, 121, statusW - 32, 15.5, true, C.navy, 1.05);

    const graphX = m + 42, graphY = 201, graphW = 453, graphH = 244;
    displayWrite("Расчётная динамика", m, 171, 485, 15.5, false, C.ink, 1);
    write("Синяя линия - счёт ПДС; серая - личные взносы.", m + 178, 175, 310, 8.6, false, C.gray, 1);
    const values = D.years.map(row => Math.max(0, row.v));
    const contribValues = D.years.map(row => Math.max(0, row.contrib == null ? 0 : row.contrib));
    const scaleMax = Math.max(D.target, D.V, Math.max.apply(null, values), 1);
    stroke(C.line); doc.setLineWidth(0.6);
    for (let i = 0; i <= 4; i++) { const gy = graphY + graphH - graphH * i / 4; doc.line(graphX, gy, graphX + graphW, gy); writeRight(compactRub(scaleMax * i / 4), graphX - 8, gy + 3, 7.2, false, C.gray); }
    const points = values.map((value, i) => ({ x: graphX + (D.years.length === 1 ? 0 : graphW * i / (D.years.length - 1)), y: graphY + graphH - graphH * value / scaleMax }));
    const contribPoints = contribValues.map((value, i) => ({ x: graphX + (D.years.length === 1 ? 0 : graphW * i / (D.years.length - 1)), y: graphY + graphH - graphH * value / scaleMax }));
    stroke(C.gray2); doc.setLineWidth(1.2); doc.setLineDashPattern([4, 4], 0);
    contribPoints.forEach((point, i) => { if (i) doc.line(contribPoints[i - 1].x, contribPoints[i - 1].y, point.x, point.y); });
    doc.setLineDashPattern([], 0); stroke(C.blue); doc.setLineWidth(2.5);
    points.forEach((point, i) => { if (i) doc.line(points[i - 1].x, points[i - 1].y, point.x, point.y); });
    const targetY = graphY + graphH - graphH * Math.min(1, D.target / scaleMax);
    stroke(C.ink); doc.setLineWidth(0.8); doc.setLineDashPattern([3, 3], 0); doc.line(graphX, targetY, graphX + graphW, targetY); doc.setLineDashPattern([], 0);
    write("Цель " + compactRub(D.target), graphX + 6, Math.max(graphY - 12, targetY - 17), 120, 8.2, true, C.ink, 1);
    const tickEvery = Math.max(1, Math.ceil(D.years.length / 6));
    D.years.forEach((row, i) => { if (i % tickEvery === 0 || i === D.years.length - 1) writeCenter(String(row.y), points[i].x, graphY + graphH + 18, 7.2, false, C.gray); });

    const goalSnap = D.hg || D.hp, compX = 553, compY = 171, compW = w - m - compX;
    card(compX, compY, compW, 318);
    displayWrite("Из чего складывается цель", compX + 18, compY + 18, compW - 36, 15.5, false, C.ink, 1.1);
    write("На момент достижения", compX + 18, compY + 47, compW - 36, 8.4, false, C.gray, 1);
    displayWrite(D.g ? D.rub(goalSnap.value) : "Цель не достигнута", compX + 18, compY + 65, compW - 36, fitValue(D.g ? D.rub(goalSnap.value) : "Цель не достигнута", compW - 36, 22, 14), true, C.navy, 1.05);
    const composition = [["Личные взносы", goalSnap.contrib, C.navy, ""], ["Господдержка", goalSnap.cofin, C.blue, "1"], ["Налоговый вычет", goalSnap.ded, C.sky, "3"], ["Расчётный доход", goalSnap.inc, C.pale, "2"]];
    const barY = compY + 111, barW = compW - 36, total = Math.max(1, goalSnap.value); let barX = compX + 18;
    composition.forEach(item => { const part = barW * Math.max(0, item[1]) / total; if (part > 0) { fill(item[2]); doc.rect(barX, barY, part, 18, "F"); barX += part; } });
    composition.forEach((item, i) => {
      const rowY = compY + 154 + i * 39; fill(item[2]); doc.circle(compX + 22, rowY + 2, 3, "F");
      footLabel(item[0], item[3], compX + 33, rowY + 5, 8.8, false, C.gray);
      writeRight(D.rub(item[1]), compX + compW - 18, rowY + 6, 10.5, true, C.navy);
      if (i < composition.length - 1) rule(rowY + 19, compX + 18, compW - 36);
    });
    write(D.reinvest ? "Возврат НДФЛ включён только при повторном внесении на счёт." : "Возврат НДФЛ показан справочно и не включён в накопления.", compX + 18, compY + 289, compW - 36, 8.2, false, C.gray, 1.18);
    write("Доходность 10 % годовых принята только для примера и не гарантируется.", m, 514, contentW, 8.8, false, C.gray, 1.2);

    /* Page 3. The current calendar period, scenarios and the next action. */
    nextPage("Ваш маршрут на старте");
    const leftX = m, topY = 88, leftW = 365, topH = 312, rightX = leftX + leftW + 16, rightW = w - m - rightX;
    card(leftX, topY, leftW, topH);
    const monthlyCount = D.monthly > 0 ? Math.max(0, Math.round((D.fy.own0 - D.first) / D.monthly)) : 0;
    const countText = monthlyCount + " " + D.plural(monthlyCount, ["ежемесячный взнос", "ежемесячных взноса", "ежемесячных взносов"]);
    displayWrite("До 31 декабря " + D.startYear, leftX + 18, topY + 17, leftW - 36, 18, false, C.ink, 1.08);
    write(countText + (D.first ? " + стартовый взнос" : ""), leftX + 18, topY + 45, leftW - 36, 9.2, false, C.gray, 1.2);
    const currentRows = [["Ваши взносы", "", D.fy.own0, "за оставшийся период года"], ["Господдержка", "1", D.fy.gov0, "будет зачислена позднее"], ["Возврат НДФЛ", "3", D.reinvest ? D.fy.ded0 : 0, D.reinvest ? "после оформления и повторного внесения" : "не включён в расчёт"]];
    currentRows.forEach((item, i) => {
      const y = topY + 87 + i * 57; footLabel(item[0], item[1], leftX + 18, y + 4, 8.7, false, C.gray);
      displayWrite(D.rub(item[2]), leftX + 18, y + 13, 150, 16, true, C.navy, 1.05);
      write(item[3], leftX + 174, y + 14, leftW - 192, 8.2, false, C.gray, 1.18);
      if (i < currentRows.length - 1) rule(y + 42, leftX + 18, leftW - 36);
    });
    const periodExplanation = monthlyCount === 1 ? "Почему здесь " + D.rub(D.fy.own0) + ": до конца текущего года в расчёте остался один ежемесячный взнос." : "Сумма рассчитана за оставшуюся часть текущего календарного года — до 31 декабря.";
    write(periodExplanation, leftX + 18, topY + 267, leftW - 36, 8.7, true, C.ink, 1.22);

    card(rightX, topY, rightW, topH);
    displayWrite("Если изменить взнос", rightX + 18, topY + 17, rightW - 36, 18, false, C.ink, 1.08);
    write("При тех же возрасте, доходе и горизонте", rightX + 18, topY + 45, rightW - 36, 8.6, false, C.gray, 1.2);
    write("ВЗНОС", rightX + 18, topY + 72, 90, 7.7, true, C.gray, 1); write("К " + D.payYear + " ГОДУ", rightX + 122, topY + 72, 105, 7.7, true, C.gray, 1); writeRight("ЦЕЛЬ", rightX + rightW - 18, topY + 80, 7.7, true, C.gray); rule(topY + 91, rightX + 18, rightW - 36);
    D.scen.slice(0, 4).forEach((scenario, i) => {
      const y = topY + 95 + i * 38;
      if (scenario.me) { fill(C.fill3); doc.roundedRect(rightX + 10, y, rightW - 20, 33, 8, 8, "F"); fill(C.blue); doc.rect(rightX + 10, y, 3, 33, "F"); }
      write(D.rub(scenario.m), rightX + 18, y + 8, 100, 9.2, scenario.me, scenario.me ? C.blue : C.ink, 1);
      write(D.rub(scenario.v), rightX + 122, y + 8, 115, 9.2, true, C.navy, 1);
      writeRight(scenario.gTxt.replace("миллион ", ""), rightX + rightW - 18, y + 18, 7.8, false, C.gray);
    });
    write("Если расчётная доходность меняется", rightX + 18, topY + 254, rightW - 36, 9.2, true, C.ink, 1);
    D.yields.forEach((scenario, i) => { const cellW = (rightW - 36) / 3, x = rightX + 18 + i * cellW; write(Math.round(scenario.r * 100) + " %", x, topY + 276, cellW - 8, 8.2, false, C.gray, 1); write(compactRub(scenario.v), x, topY + 290, cellW - 8, 10.5, true, C.navy, 1); });

    const actionY2 = 420, actionH2 = 111; card(m, actionY2, contentW, actionH2, C.blue);
    displayWrite("Следующий шаг", m + 22, actionY2 + 19, 300, 18, false, C.white, 1.08);
    write("Проверьте правила фонда, условия выплат и оформите договор онлайн.", m + 22, actionY2 + 49, 455, 9.4, false, C.pale, 1.22);
    const buttonW = 235, buttonX = w - m - buttonW - 18; fill(C.orange); doc.roundedRect(buttonX, actionY2 + 29, buttonW, 52, 12, 12, "F");
    writeCenter("Оформить через Госуслуги", buttonX + buttonW / 2, actionY2 + 61, 10.5, true, C.white); doc.link(buttonX, actionY2 + 29, buttonW, 52, { url: D.contractUrl });

    /* Page 4. Six mandatory notes in a compact three-column appendix. */
    nextPage("Условия расчёта и источники");
    const introEnd = write(introNode.textContent, m, 79, contentW, 9, false, C.gray, 1.14);
    const gridTop = introEnd + 6, gridBottom = footerY - 10;
    const colGap = 10, colW = (contentW - colGap * 2) / 3, rowGap = 6;
    const rowH = (gridBottom - gridTop - rowGap) / 2;
    if (rowH < 190) throw new Error("Юридический текст не помещается в безопасную область PDF");
    function legalBlock(note, index, x, y) {
      card(x, y, colW, rowH, C.white, 12);
      const pad = 12, titleX = x + 39, titleW = colW - 39 - pad;
      write(String(index + 1).padStart(2, "0"), x + pad, y + 11, 24, 14, true, C.blue, 1);
      const title = note.title.replace(/^\d+\.\s*/, "");
      const titleEnd = write(title, titleX, y + 11, titleW, 10.2, true, C.ink, 1.14);
      const bodyEnd = write(note.body, x + pad, titleEnd + 4, colW - pad * 2, 9.2, false, C.ink, 1.12);
      const linkEnd = link(note.source, note.url, x + pad, bodyEnd + 2, colW - pad * 2, 9, C.blue, true);
      if (linkEnd > y + rowH - 5) throw new Error("Юридический текст не помещается без уменьшения шрифта: пункт " + (index + 1) + " (" + Math.round(linkEnd) + " > " + Math.round(y + rowH - 5) + ")");
    }
    notes.forEach((note, index) => {
      const col = index % 3, row = Math.floor(index / 3);
      legalBlock(note, index, m + col * (colW + colGap), gridTop + row * (rowH + rowGap));
    });

    const actualPages = doc.getNumberOfPages();
    if (actualPages !== 4) throw new Error("Некорректное число страниц PDF: " + actualPages);
    for (let page = 1; page <= actualPages; page++) footer(page, actualPages);
    return doc.output("blob");
  };
})();
