/* Client-ready personal PDS plan.
   The layout is intentionally fixed to seven A4 landscape pages so that the
   downloaded document is identical on desktop and mobile and no card can be
   split by automatic pagination. */
(() => {
  "use strict";

  const C = {
    ink: "#1C1F35",
    blue: "#0051FF",
    navy: "#283069",
    paper: "#F4F5FF",
    white: "#FFFFFF",
    gray: "#7D7D7D",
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

    const w = 841.89;
    const h = 595.28;
    const m = 42;
    const contentW = w - 2 * m;
    const footerY = h - 33;
    const doc = new window.jspdf.jsPDF({
      unit: "pt",
      format: [w, h],
      orientation: "landscape",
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
      return String(value == null ? "" : value).replace(/\u00a0/g, " ");
    }
    function wrapped(value, size, bold, maxW) {
      font(size, bold);
      return doc.splitTextToSize(clean(value), maxW);
    }
    function write(value, x, top, maxW, size = 12, bold = false, color = C.ink, leading = 1.34, options) {
      const lines = wrapped(value, size, bold, maxW);
      const step = size * leading;
      doc.setTextColor(color);
      lines.forEach((line, i) => doc.text(line, x, top + size + i * step, options));
      return top + lines.length * step;
    }
    function writeRight(value, x, baseline, size = 12, bold = false, color = C.ink) {
      font(size, bold);
      doc.setTextColor(color);
      doc.text(clean(value), x, baseline, { align: "right" });
    }
    function panel(x, y, bw, bh, color = C.white, radius = 16) {
      fill(color);
      doc.roundedRect(x, y, bw, bh, radius, radius, "F");
    }
    function background(color = C.paper) {
      fill(color);
      doc.rect(0, 0, w, h, "F");
    }
    function pageHeader(title, eyebrow = "Цель миллион  /  Личный план") {
      fill(C.blue);
      doc.rect(0, 0, w, 7, "F");
      write(eyebrow, m, 28, contentW, 10, true, C.blue);
      write(title, m, 51, contentW, 29, true, C.ink, 1.12);
    }
    function nextPage(title, eyebrow) {
      doc.addPage([w, h], "landscape");
      pageNo += 1;
      background();
      pageHeader(title, eyebrow);
    }
    function footer(n) {
      doc.setPage(n);
      stroke(C.line);
      doc.setLineWidth(0.6);
      doc.line(m, footerY, w - m, footerY);
      write(issuer + " · лицензия Банка России № 430", m, footerY + 6, contentW - 70, 8.4, false, C.ink, 1);
      writeRight(n + " / " + TOTAL_PAGES, w - m, footerY + 15, 9, true, C.navy);
    }
    function fitValue(value, maxW, start = 25, min = 15) {
      let size = start;
      font(size, true);
      while (doc.getTextWidth(clean(value)) > maxW && size > min) {
        size -= 1;
        font(size, true);
      }
      return size;
    }
    function metricCard(x, y, bw, bh, label, value, detail, accent = C.navy) {
      panel(x, y, bw, bh);
      write(label, x + 16, y + 14, bw - 32, 10.5, false, C.ink);
      const valueSize = fitValue(value, bw - 32, 24, 15);
      write(value, x + 16, y + 39, bw - 32, valueSize, true, accent, 1.05);
      if (detail) write(detail, x + 16, y + bh - 28, bw - 32, 9.6, false, C.ink, 1.2);
    }
    function sectionLabel(value, y) {
      write(value, m, y, contentW, 16, true, C.ink, 1.15);
    }
    function link(label, url, x, top, maxW, size = 9.5) {
      const end = write(label, x, top, maxW, size, true, C.blue, 1.2);
      doc.link(x, top, maxW, Math.max(16, end - top + 2), { url });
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

    /* 1. Cover: the approved white logo is placed only on a solid blue field. */
    background();
    const heroH = 316;
    fill(C.blue);
    doc.rect(0, 0, w, heroH, "F");
    const logoH = 55;
    doc.addImage(D.img.logo, "PNG", m, 31, logoH * 117 / 76, logoH);
    writeRight(D.dateTxt, w - m, 54, 11, false, C.white);
    write("Личный план долгосрочных сбережений", m, 111, 520, 17, false, C.white);
    write("Цель " + D.rub(D.target), m, 145, 555, 43, true, C.white, 1.02);
    const reach = D.g
      ? "По расчёту цель достижима " + D.gIn + ", в " + D.gYear + " году."
      : "При выбранных параметрах цель не достигается за 40 лет.";
    write(reach, m, 208, 540, 15.5, false, C.white, 1.25);
    if (D.img.cover) {
      const ratio = D.img.coverRatio || 1;
      const imageW = Math.min(170, 170 * ratio);
      doc.addImage(D.img.cover, "PNG", w - m - 175, 91, imageW, imageW / ratio);
    }

    const gap = 12;
    const coverCardW = (contentW - gap * 2) / 3;
    metricCard(m, 338, coverCardW, 103, "Ежемесячный взнос", D.rub(D.monthly), "по выбранному плану");
    metricCard(m + coverCardW + gap, 338, coverCardW, 103, "Стартовый взнос", D.rub(D.first), "однократно");
    metricCard(m + (coverCardW + gap) * 2, 338, coverCardW, 103, "К концу выбранного срока", D.rub(D.V), D.payYear + " год");
    const profile = D.chips.slice(D.first ? 2 : 1).join(" · ");
    write(profile + ". Расчёт предварительный; доходность 10 % годовых принята только для примера [2].",
      m, 458, contentW, 10.5, false, C.ink, 1.28);

    /* 2. Two different milestones and composition of the target. */
    nextPage("Ваш путь к цели");
    write("Момент достижения миллиона и итог выбранного срока — это две разные контрольные точки.",
      m, 100, contentW, 12.5, false, C.ink);
    const milestoneW = (contentW - 14) / 2;
    const goalSnap = D.hg || D.hp;
    metricCard(m, 137, milestoneW, 105, "Цель " + D.rub(D.target),
      D.g ? D.rub(goalSnap.value) : "не достигнута",
      D.g ? D.gYear + " год · " + D.gIn : "за 40 лет");
    metricCard(m + milestoneW + 14, 137, milestoneW, 105, "К концу выбранного срока",
      D.rub(D.V), D.payYear + " год");
    write("После достижения цели расчёт продолжается до конца выбранного срока накопления.",
      m, 255, contentW, 10.5, false, C.gray);
    sectionLabel("Из чего складывается сумма к моменту достижения цели", 286);

    const comp = [
      ["Личные взносы", goalSnap.contrib, C.navy],
      ["Господдержка [1]", goalSnap.cofin, C.blue],
      ["Налоговый вычет [3]", goalSnap.ded, C.sky],
      ["Расчётный доход [2]", goalSnap.inc, C.pale]
    ];
    const compW = (contentW - 30) / 4;
    comp.forEach((item, i) => metricCard(m + i * (compW + 10), 325, compW, 86, item[0], D.rub(item[1]), "", item[2]));
    let barX = m;
    const barY = 437;
    const total = Math.max(1, goalSnap.value);
    comp.forEach(item => {
      const part = contentW * Math.max(0, item[1]) / total;
      if (part > 0) {
        fill(item[2]);
        doc.rect(barX, barY, part, 11, "F");
        barX += part;
      }
    });
    write(D.reinvest
      ? "В расчёте налоговый вычет оформляется через ФНС и затем самостоятельно вносится на счёт."
      : "Налоговый вычет показан справочно и не включён в сумму накоплений.",
      m, 463, contentW, 10.5, false, C.ink);

    /* 3. One continuous chart instead of two disconnected tables. */
    nextPage("Как растут сбережения");
    write("Расчётная сумма на конец каждого календарного года. Фактический результат может отличаться [2].",
      m, 100, contentW, 11.5, false, C.ink);
    const cx = m + 66;
    const cy = 152;
    const cw = contentW - 78;
    const ch = 246;
    const values = D.years.map(row => Math.max(0, row.v));
    const scaleMax = Math.max(1000000, Math.ceil(Math.max(...values, D.V) / 1000000) * 1000000);
    stroke(C.line);
    doc.setLineWidth(0.6);
    for (let i = 0; i <= 4; i++) {
      const gy = cy + ch - ch * i / 4;
      doc.line(cx, gy, cx + cw, gy);
      writeRight(compactRub(scaleMax * i / 4), cx - 10, gy + 3, 8.5, false, C.gray);
    }
    stroke(C.blue);
    doc.setLineWidth(2.4);
    const points = values.map((value, i) => ({
      x: cx + (D.years.length === 1 ? 0 : cw * i / (D.years.length - 1)),
      y: cy + ch - ch * value / scaleMax
    }));
    points.forEach((point, i) => {
      if (i) doc.line(points[i - 1].x, points[i - 1].y, point.x, point.y);
      fill(C.blue);
      doc.circle(point.x, point.y, 2.7, "F");
      if (i % 3 === 0 || i === points.length - 1) {
        write(String(D.years[i].y), point.x - 18, cy + ch + 12, 36, 8.5, false, C.gray, 1, { align: "center" });
      }
    });
    const goalIndex = values.findIndex(value => value >= D.target);
    if (goalIndex >= 0) {
      const gx = points[goalIndex].x;
      stroke(C.orange);
      doc.setLineWidth(1.3);
      doc.line(gx, cy - 5, gx, cy + ch + 3);
      write("1 млн ₽", Math.min(gx + 7, w - m - 60), cy - 18, 60, 9, true, C.orange);
    }
    const keyYears = [0, goalIndex >= 0 ? goalIndex : Math.floor((D.years.length - 1) / 2), D.years.length - 1]
      .filter((value, index, array) => value >= 0 && array.indexOf(value) === index);
    const keyW = (contentW - 10 * (keyYears.length - 1)) / keyYears.length;
    keyYears.forEach((index, i) => {
      const row = D.years[index];
      metricCard(m + i * (keyW + 10), 446, keyW, 76, String(row.y), D.rub(row.v), "");
    });

    /* 4. Scenario comparison. */
    nextPage("Как параметры меняют результат");
    write("Сравнение при том же возрасте, доходе и сроке накопления.", m, 100, contentW, 11.5);
    const scenarioW = (contentW - 14) / 2;
    D.scen.forEach((scenario, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      metricCard(
        m + col * (scenarioW + 14),
        136 + row * 116,
        scenarioW,
        102,
        (scenario.me ? "Ваш вариант · " : "") + D.rub(scenario.m) + " в месяц",
        D.rub(scenario.v),
        scenario.gTxt
      );
    });
    sectionLabel("Как влияет расчётная доходность [2]", 376);
    const yieldW = (contentW - 20) / 3;
    D.yields.forEach((scenario, i) => {
      metricCard(m + i * (yieldW + 10), 411, yieldW, 92,
        Math.round(scenario.r * 100) + " % годовых", D.rub(scenario.v), "к " + D.payYear + " году");
    });

    /* 5. First year, payout reference and a clear final action. */
    nextPage("Первый год, выплаты и следующий шаг");
    const firstW = (contentW - 20) / 3;
    const firstYearCards = [
      ["Личные взносы в " + D.startYear + " году", D.rub(D.fy.own0), "с текущего месяца"],
      ["Господдержка за год [1]", D.rub(D.fy.gov0), "ориентир; зачисляется позже"],
      ["Налоговый вычет [3]", D.rub(D.reinvest ? D.fy.ded0 : 0), D.reinvest ? "при повторном внесении" : "не включён в накопления"]
    ];
    firstYearCards.forEach((item, i) => metricCard(m + i * (firstW + 10), 116, firstW, 91, item[0], item[1], item[2]));

    const leftW = 452;
    panel(m, 229, leftW, 119);
    write("Когда можно обратиться за выплатой [4]", m + 18, 244, leftW - 36, 13.5, true, C.navy);
    const payoutText = D.now15
      ? "Возрастное основание уже выполнено. План сохраняет выбранный срок для сравнения сценариев."
      : "По введённым параметрам основание ожидается в " + D.payYear + " году.";
    write(payoutText, m + 18, 273, leftW - 36, 10.5, false, C.ink);
    write("Ориентир при выплатах 10 лет", m + 18, 314, 220, 9.5, false, C.gray);
    writeRight(D.rub(D.pay10) + " в месяц", m + leftW - 18, 329, 19, true, C.navy);

    const qr = window.__PDF_QR;
    const actionX = m + leftW + 14;
    const actionW = contentW - leftW - 14;
    panel(actionX, 229, actionW, 119, C.white);
    if (qr) {
      const side = 78;
      const unit = side / qr.rows.length;
      fill(C.ink);
      qr.rows.forEach((row, ry) => Array.from(row).forEach((cell, rx) => {
        if (cell === "1") doc.rect(actionX + 15 + rx * unit, 244 + ry * unit, unit + 0.05, unit + 0.05, "F");
      }));
      write("Открыть калькулятор", actionX + 108, 249, actionW - 123, 12.5, true, C.navy);
      link("million.gazfond-pn.com/v17", qr.url, actionX + 108, 285, actionW - 123, 9.5);
    }

    panel(m, 374, contentW, 82, C.blue, 14);
    write("Проверьте условия и перейдите к оформлению договора", m + 20, 390, contentW - 220, 15, true, C.white);
    write("Перед заключением договора ознакомьтесь с правилами фонда и условиями выплат [4, 6].",
      m + 20, 421, contentW - 220, 10, false, C.white);
    writeRight("Оформить через Госуслуги", w - m - 20, 424, 12, true, C.white);
    doc.link(m, 374, contentW, 82, { url: D.contractUrl });
    write("Вопросы можно задать по телефону 8 800 700-85-85. Звонок по России бесплатный.",
      m, 476, contentW, 10.5, false, C.ink);

    function legalRow(note, y, rowH, bodySize) {
      panel(m, y, contentW, rowH, C.white, 12);
      const left = 195;
      write(note.title, m + 16, y + 14, left - 28, 11.3, true, C.navy, 1.22);
      link(note.source, note.url, m + 16, y + rowH - 31, left - 28, 8.8);
      write(note.body, m + left, y + 14, contentW - left - 16, bodySize, false, C.ink, 1.28);
    }
    function legalPage(title, subset, intro) {
      nextPage(title, "Цель миллион  /  Приложение");
      let startY = 103;
      if (intro) startY = write(intro, m, 101, contentW, 9.8, false, C.gray, 1.25) + 13;
      const available = footerY - 12 - startY;
      let bodySize = 10;
      let heights;
      function measure(size) {
        return subset.map(note => {
          const bodyLines = wrapped(note.body, size, false, contentW - 211).length;
          const titleLines = wrapped(note.title, 11.3, true, 167).length;
          return Math.max(86, 28 + Math.max(bodyLines * size * 1.28, titleLines * 13.8 + 24));
        });
      }
      heights = measure(bodySize);
      while (heights.reduce((a, b) => a + b, 0) + 10 * (heights.length - 1) > available && bodySize > 8.6) {
        bodySize -= 0.2;
        heights = measure(bodySize);
      }
      const required = heights.reduce((a, b) => a + b, 0) + 10 * (heights.length - 1);
      if (required > available + 0.5) throw new Error("Юридический текст не помещается в безопасную область PDF");
      let rowY = startY;
      subset.forEach((note, index) => {
        legalRow(note, rowY, heights[index], bodySize);
        rowY += heights[index] + 10;
      });
    }

    legalPage("Условия расчёта и сноски", notes.slice(0, 3), introNode.textContent);
    legalPage("Условия расчёта и сноски · продолжение", notes.slice(3), "");

    const actualPages = doc.getNumberOfPages();
    if (actualPages !== TOTAL_PAGES) throw new Error("Некорректное число страниц PDF: " + actualPages);
    for (let n = 1; n <= actualPages; n++) footer(n);
    return doc.output("blob");
  };
})();
