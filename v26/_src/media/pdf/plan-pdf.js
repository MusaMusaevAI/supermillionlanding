const buildPlanPdf = (function () {
  "use strict";
  // Цвета и шрифты из kit/gazfond.css. Размеры макета в пунктах PDF.
  var C = {
    ink: "#1C1F35", ink2: "#283069", muted: "#515974",
    white: "#FFFFFF", card: "#F4F5FF", line: "#DADEEF", check: "#9099B5",
    blue: "#0051FF", sky: "#67A9FF", warm: "#FF7D4A"
  };

  return function build(D, phone, assets, contractUrl) {
    const { jsPDF, fonts, img, qr: code } = assets;
    var G = phone ? { w: 360, h: 780, m: 24 } : { w: 841.89, h: 595.28, m: 44 };
    var W = G.w - G.m * 2, pages = 6, pageNo = 0;
    var doc = new jsPDF({ unit: "pt", format: [G.w, G.h], orientation: phone ? "portrait" : "landscape", compress: true });
    doc.addFileToVFS("Inter-500.ttf", fonts[0]); doc.addFont("Inter-500.ttf", "Inter", "normal");
    doc.addFileToVFS("Inter-700.ttf", fonts[1]); doc.addFont("Inter-700.ttf", "Inter", "bold");
    [500, 700].forEach(function (weight) {
      var file = "InterDisplay-" + weight + ".ttf";
      doc.addFileToVFS(file, fonts[weight === 500 ? 2 : 3]);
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

    // В модели месяцы нумеруются с единицы, в истории и календаре — с нуля.
    const n = D.g || D.hist.length, reached = D.g !== null;
    const goal = D.hist[n - 1], total = Math.round(goal.value);
    const own = Math.round(goal.contrib), gov = Math.round(goal.cofin), tax = Math.round(goal.dedRe);
    // Остаток после округления остальных строк сохраняет точное равенство с итогом.
    const earned = total - own - gov - tax;
    const target = rub(D.target), million = D.target === 1000000;
    const first = rub(D.monthly + D.first), monthly = rub(D.monthly);
    const rate = Math.round(D.rate * 100) + NB + "%";
    const date = D.calDate, goalDate = date(n - 1), eligible = D.po.basis === "now";
    const income = D.k === 1 ? "до 80 000 ₽ включительно" :
      D.k === 0.5 ? "свыше 80 000 до 150 000 ₽ включительно" : "свыше 150 000 ₽";
    const share = rub(1) + NB + ":" + NB + rub(1 / D.k);
    const payments = count => count + NB + D.plural(count, ["платёж", "платежа", "платежей"]);
    function duration(months) {
      const years = Math.floor(months / 12), rest = months % 12;
      const parts = [];
      if (years) parts.push(years + NB + D.plural(years, ["год", "года", "лет"]));
      if (rest) parts.push(rest + NB + D.plural(rest, ["месяц", "месяца", "месяцев"]));
      return parts.join(" и ");
    }
    const titleCase = text => text[0].toUpperCase() + text.slice(1);
    const milestone = titleCase(goalDate) + " — " + rub(total);
    const size = (desktop, mobile) => phone ? mobile : desktop;

    // Суммы, даты и короткие предлоги не разрываются при переносе.
    function typeset(s) {
      return String(s).replace(/(\d) (?=\d{3}\b|₽|%|млн|лет|год|месяц)/g, "$1" + NB)
        .replace(/(^| )([ВвКкСсУуИиОо]|[Нн]а|[Пп]о|[Зз]а|[Ии]з|[Оо]т|[Дд]о|[Нн]е) /g, "$1$2" + NB);
    }
    function text(s, x, y, fs, bold, c, align) {
      font(fs, bold);
      color(c || C.ink);
      doc.text(String(s), x, y + fs * 0.8, {align: align || "left"});
    }
    function label(s, x, y, width, fs, bold, c, align) {
      text(s, x, y, fit(s, fs, width, bold), bold, c, align);
    }
    function paragraph(s, x, y, width, fs, c, bold, leading) {
      font(fs, bold);
      const lines = doc.splitTextToSize(typeset(s), width), step = fs * (leading || 1.34);
      lines.forEach((line, i) => text(line, x, y + step * i, fs, bold, c || C.muted));
      return y + lines.length * step;
    }
    function box(x, y, w, h, r, c) {
      fill(c);
      doc.roundedRect(x, y, w, h, r, r, "F");
    }
    function rule(y, x = m, w = W) {
      stroke(C.line);
      doc.setLineWidth(0.8);
      doc.line(x, y, x + w, y);
    }
    function art(key, x, y, side) {
      doc.addImage(img[key], "JPEG", x, y, side, side, key, "FAST");
    }
    function page() {
      if (pageNo++) doc.addPage([G.w, G.h]);
      const h = size(36, 31);
      doc.addImage(img.logo, "PNG", m, 18, h * 703 / 452, h, "logo", "FAST");
      if (pageNo === pages) {
        label("Дата расчёта " + D.dateTxt, right - size(76, 52), size(30, 28),
          W - size(170, 114), size(11, 10), false, C.muted, "right");
      }
      text(pageNo + " / " + pages, right, size(29, 27), size(12, 11), true, C.blue, "right");
      rule(size(69, 63));
    }
    function heading(title, image) {
      page();
      if (phone) {
        label(title, m, 87, W, 24, true);
      } else {
        art(image, right - 90, 77, 90);
        label(title, m, 94, W - 102, 34, true);
      }
    }

    // 1. Параметры взносов и только один горизонт — первая дата достижения цели.
    function cover() {
      page();
      const l = size(490, W);
      if (phone) art("goal", (G.w - 170) / 2, 77, 170);
      else art("goal", right - 280, 91, 280);
      text("Ваша цель в ПДС", m, size(113, 262), size(21, 17), true, C.ink2);
      label(target, m - 2, size(153, 295), l, size(77, 54), true, C.blue);
      const covered = D.first >= D.target;
      const late = D.requestedMonths && n > D.requestedMonths;
      const early = D.requestedMonths && n < D.requestedMonths;
      const timing = !reached ? "За 40 лет цель не достигнута" :
        covered ? "Стартовый взнос уже покрывает цель" :
        late ? "Цель достижима позже выбранного срока" :
        early ? "Цель достижима раньше выбранного срока" : "Когда вы достигнете цели";
      label(timing, m, size(266, 380), l, size(16, 14), false, C.muted);
      label(reached ? titleCase(goalDate) : "Не хватает " + rub(D.target - total),
        m, size(294, 404), l, size(37, 29), true);
      const rows = [
        ["Ежемесячный взнос", monthly],
        ["Стартовый взнос", D.first ? rub(D.first) : rub(0)],
        [reached ? "Ваши взносы до цели" : "Ваши взносы за 40 лет", rub(own)],
        ["Сверх ваших взносов", "+ " + rub(total - own)]
      ];
      if (phone) {
        rows.forEach(([key, val], i) => {
          const y = 468 + i * 49;
          rule(y);
          text(key, m, y + 17, 13, false, C.muted);
          label(val, right, y + 15, 151, 16, true, i === 3 ? C.blue : C.ink, "right");
        });
      } else {
        rows.forEach(([key, val], i) => {
          const x = i % 2 ? X2 : m, y = 381 + Math.floor(i / 2) * 67;
          rule(y, x, HW);
          text(key, x, y + 23, 14, false, C.muted);
          label(val, x + HW, y + 19, 185, 21, true, i === 3 ? C.blue : C.ink, "right");
        });
      }
      const y = size(512, 677);
      box(m, y, W, size(52, 72), 12, C.card);
      const summary = !reached ? "По плану получится " + rub(total) + ". Увеличьте взнос или пересмотрите цель." :
        covered ? "С учётом первого ежемесячного взноса и дохода на счёте будет " + rub(total) + "." :
        late ? "За " + duration(D.requestedMonths) + " цель не достигнута. При максимальном взносе за " +
          payments(n) + " накопится " + rub(total) + "." :
        "С " + date(0, "g") + " года — " + payments(n) + ". По расчёту накопится " + rub(total) + ".";
      paragraph(summary, m + 16, y + size(17, 12), W - 32, size(13, 12), C.ink2, true);
    }

    // 2. Цвет и порядок источников совпадают с калькулятором на странице.
    function sources() {
      heading(!reached ? "Из чего сложатся накопления" :
        million ? "Из чего сложится миллион" : "Как сложится сумма к цели", "sources");
      const excess = total - D.target;
      const previousGap = n > 1 ? D.target - Math.round(D.hist[n - 2].value) : 0;
      const explanation = !reached ? "До цели не хватает " + rub(-excess) + "." :
        (previousGap > 0 ? "Месяцем раньше до цели будет не хватать " + rub(previousGap) + ". " : "") +
        (excess > 0 ? "В " + date(n - 1, "p").split(" ")[0] + " сумма превысит цель на " + rub(excess) + "." :
          "В этом месяце сумма достигнет цели.");
      const items = [
        ["Ваши взносы", payments(n) + " по " + monthly + (D.first ? " и ещё " + rub(D.first) + " на старте" : ""), own, C.ink2],
        ["Господдержка", gov ? share + ", до 36 000 ₽ в год" : "К этой дате ещё нет поступлений", gov, C.blue],
        ["Возврат НДФЛ", D.reinvest ? tax ? "Вы снова вносите возвращённый налог" : "К этой дате ещё нет возврата" :
          "Возврат на счёт в расчёт не включён", tax, C.sky],
        ["Доход от фонда", "В расчёте принята доходность " + rate + " годовых", earned, "#6ADCF5"]
      ];
      text("Накопления в " + date(n - 1, "p") + " года", m, size(151, 139), size(15, 14), false, C.muted);
      label(rub(total), m, size(175, 164), size(330, W), size(40, 35), true, C.blue);
      paragraph(explanation, phone ? m : m + 340, size(174, 218), size(W - 340, W), size(14, 12.5), C.ink2);
      let offset = 0;
      const barY = size(239, 281), barH = size(29, 24);
      items.forEach(([, , amount, c]) => {
        if (!amount) return;
        fill(c);
        doc.rect(m + offset, barY, W * amount / total, barH, "F");
        offset += W * amount / total;
      });
      items.forEach(([key, note, amount, c], i) => {
        const y = size(287 + i * 57, 326 + i * 82);
        if (i) rule(y);
        fill(c);
        doc.circle(m + 5, y + size(28, 22), 5, "F");
        text(key, m + 19, y + size(20, 14), size(16, 15), true);
        label(rub(amount), right, y + size(18, 14), size(163, 149), size(19, 15.5), true, C.ink2, "right");
        paragraph(note, phone ? m + 19 : m + 211, y + size(21, 40), size(362, W - 19), size(12.5, 12.2));
      });
      rule(size(516, 657));
      paragraph("Сверх ваших взносов получится " + rub(total - own) +
        ". Здесь учтён и доход, который фонд ещё не зачислил.",
        m, size(532, 678), W, size(12.5, 12.2), C.ink2);
    }

    // 3. Первые зачисления берём из истории того же сценария, без второй модели льгот.
    function actions() {
      heading("Что сделать и что получить", "checklist");
      const untilYearEnd = 12 - D.startMonth, year = D.startYear, next = year + 1;
      const inFirstYear = D.hist[Math.min(n, untilYearEnd) - 1].contrib;
      const firstGov = D.hist[untilYearEnd + 6].cofin;
      const firstTax = D.hist[untilYearEnd + 3].dedRe;
      const intro = reached ? milestone : "За 40 лет — " + rub(total) + ". Цель не достигнута.";
      label(intro, m, size(144, 128), size(W - 108, W), size(15, 13), false, C.muted);
      const steps = [
        ["Заключите договор", first,
          "В " + date(0, "p") + " года внесите " + (D.first ? rub(D.first) + " на старте и " + monthly + " за первый месяц." : "первый платёж. Сохраните подтверждение перевода.")],
        n === 1 ? ["Проверьте баланс", rub(total),
          "По расчёту цель достижима в первый месяц. Фактический результат проверьте в личном кабинете фонда."] :
          ["Настройте автоплатёж", monthly,
            "С " + date(1, "g") + " года вносите по " + monthly + " в месяц. Впереди ещё " + payments(n - 1) + "."],
        ["Сверьте взносы за год", rub(inFirstYear),
          n < untilYearEnd ? "Взносы до цели. Для господдержки за год нужно внести не менее 2 000 ₽." :
            "Для господдержки за " + year + " год на счёт до конца декабря должно поступить не менее 2 000 ₽."],
        gov && firstGov ? ["Проверьте господдержку", "+ " + rub(firstGov),
          "За взносы " + year + " года поддержка поступит в " + next + " году. Заявление подавать не нужно."] :
          ["Учтите срок зачисления", "0 ₽",
            !firstGov ? "В первый год взносы ниже 2 000 ₽. Проверьте сумму взносов в следующем году до конца декабря." :
            "Поддержку начисляют в следующем году. По расчёту вы достигнете цели раньше."],
        tax ? ["Оформите вычет в ФНС", "+ " + rub(firstTax),
          "В " + next + " году внесите возврат НДФЛ за " + year + " год на счёт ПДС. Повторяйте ежегодно, если есть право на вычет."] :
          ["Проверьте право на вычет", "0 ₽",
            D.reinvest ? "До цели возврат ещё не поступит. Уточните в ФНС условия вычета за первый год." :
              "В этом плане возврат НДФЛ не добавляется к накоплениям. Условия вычета уточните в ФНС."]
      ];
      steps.forEach(([key, amount, note], i) => {
        const y = size(180 + 59 * i, 159 + 96 * i);
        rule(y);
        const x = m + size(34, 24);
        text(String(i + 1), m + 2, y + size(21, 14), size(16, 14), true, C.blue);
        label(key, x, y + size(21, 14), size(207, 183), size(15.5, 14), true);
        label(amount, right, y + size(20, 13), size(129, 99), size(17, 15), true, C.ink2, "right");
        const noteWidth = size(358, W - 24), fs = size(12, 12.2);
        font(fs, false);
        const lines = doc.splitTextToSize(typeset(note), noteWidth).length;
        paragraph(note, phone ? x : m + 260, y + size((59 - lines * fs * 1.34) / 2, 39), noteWidth, fs);
      });
      const y = size(488, 651), earlier = reached && D.without > n && D.without <= D.hist.length;
      const benefit = earlier ? "С ПДС на " + duration(D.without - n) + " раньше" : "Сверх ваших взносов — " + rub(total - own);
      const detail = earlier ? "В копилке без процентов вы достигнете цели в " + date(D.without - 1, "p") +
        " года. К этому моменту вы внесёте " + rub(D.hist[D.without - 1].contrib) + "." :
        "При тех же взносах без процентов и поддержки к концу " + date(n - 1, "g") + " года у вас будет " + rub(own) + ".";
      box(m, y, W, size(78, 105), 13, C.card);
      label(benefit, m + 16, y + 14, W - 32, size(20, 16), true, C.blue);
      paragraph(detail, m + 16, y + size(44, 40), W - 32, size(13, 12), C.ink2);
    }

    // 4. Право на выплаты не останавливает взносы до цели. Если цель достигнута
    // раньше, показываем и отдельный прогноз при продолжении взносов.
    function timeline() {
      const months = Math.max(n, D.pm), end = months - 1;
      const continuation = months > n;
      const shortTerm = months < 60;
      const yearStep = Math.max(1, Math.ceil((D.calYear(end) - D.startYear) / 15));
      const title = !reached ? "Прогноз на 40 лет" :
        !continuation ? (shortTerm || yearStep > 1 ? "Как вы достигнете цели" : "Год за годом до цели") :
        eligible ? "Если продолжать копить" : shortTerm ? "Накопления до выплат" : "Год за годом до выплат";
      heading(title, "map");
      const rows = [];
      const checkpoints = new Set([n - 1, end]);
      if (shortTerm) {
        const step = months < 36 ? 3 : 6;
        checkpoints.add(0);
        for (let i = step - 1; i < end; i += step) checkpoints.add(i);
      } else {
        // На длинных сроках оставляем место для точных дат цели и прогноза.
        for (let i = 11 - D.startMonth; i < end; i += 12 * yearStep) {
          if (D.calYear(i) !== D.calYear(n - 1)) checkpoints.add(i);
        }
      }
      let prev = 0;
      for (const index of Array.from(checkpoints).sort((a, b) => a - b)) {
        const year = D.calYear(index), isGoal = reached && index === n - 1;
        const h = D.hist[index], last = index === end, count = Math.floor(h.value / 1e6);
        let note = "";
        if (isGoal) note = (million ? "Первый миллион" : "Цель достигнута") + " · " + goalDate.split(" ")[0];
        else if (last) note = "Прогноз · " + date(end).split(" ")[0];
        else if (shortTerm) note = titleCase(date(index).split(" ")[0]);
        else if (year === D.startYear) note = "Первые взносы";
        else if (year === D.startYear + 1 && h.cofin) note = "Первая господдержка";
        else if (year === D.startYear + 10 && h.cofin) note = "Последний год поддержки";
        else if (count > Math.floor(prev / 1e6)) note = "Рубеж " + count + " млн ₽";
        else if (prev < D.target / 2 && h.value >= D.target / 2) {
          note = Math.round(h.value) > D.target / 2 ? "Больше половины цели" : "Половина цели";
        }
        rows.push({year, note, amount: rub(h.value), isGoal, last});
        prev = h.value;
      }
      const sub = shortTerm ? "Суммы на конец указанных месяцев. Отмечайте пройденные этапы." :
        yearStep > 1 ? "Суммы на конец отдельных лет. Для выделенных строк указан месяц расчёта." :
        "Суммы на конец года. Для выделенных строк указан месяц расчёта.";
      paragraph(sub, m, size(141, 122), size(W - 112, W), size(13.5, 12));
      const columns = !phone && rows.length > 8 ? 2 : 1;
      const per = Math.ceil(rows.length / columns), width = columns === 2 ? HW : W;
      const step = size(Math.min(56, 263 / per), Math.min(53, 394 / per));
      const top = size(181, 169);
      rows.forEach((row, i) => {
        const x = i < per ? m : X2;
        const y = top + (i % per) * step, center = y + step / 2;
        const highlight = row.isGoal || row.last;
        if (highlight) box(x - 5, y + 1, width + 10, step - 2, 6, row.isGoal ? C.blue : C.ink2);
        else if (i % per && !rows[i - 1].isGoal) rule(y, x, width);
        const fs = size(12.5, 11.5);
        text(row.year, x + 3, center - fs / 2, fs, true, highlight ? C.white : C.ink);
        const left = size(54, 42), amt = size(111, 101);
        label(row.note, x + left, center - fs / 2, width - amt - left - 21,
          fs - 0.6, highlight, highlight ? C.white : C.muted);
        label(row.amount, x + width - 18, center - fs / 2, amt, fs, true, highlight ? C.white : C.ink, "right");
        stroke(highlight ? C.white : C.check);
        doc.setLineWidth(0.7);
        doc.roundedRect(x + width - 10, center - 4.5, 9, 9, 2, 2, "S");
      });
      const y = top + step * per + size(17, 19);
      rule(y);
      const when = eligible ? "По возрасту вы уже можете обратиться за периодическими выплатами." :
        D.po.basis === "age" ? "За периодическими выплатами можно обратиться с " + D.po.payAge +
        " лет. Точная дата зависит от дня рождения." :
        "За периодическими выплатами можно обратиться через 15 лет с начала договора, в " + date(D.pm, "p") + " года.";
      let explanation;
      if (!reached) {
        explanation = "До цели не хватает " + rub(D.target - total) + ". Попробуйте увеличить ежемесячный взнос.";
      } else if (continuation) {
        const final = D.hist[end], extra = final.contrib - own;
        const growth = Math.round(final.value) - total - extra;
        explanation = "Если продолжать вносить по " + monthly + " в месяц, к концу " + date(end, "g") +
          " года накопится " + rub(final.value) + ". После цели это ещё " + rub(extra) + " взносов и " +
          rub(growth) + " за счёт дохода" +
          (final.cofin > goal.cofin || final.dedRe > goal.dedRe ? " и других поступлений." : ".");
      } else {
        explanation = "Взнос за " + goalDate + " года включён в расчёт. Чтобы достичь цели, вносите по " +
          monthly + " в месяц и не снимайте деньги до этого срока.";
      }
      label(milestone, m, y + 14, W, size(21, 17), true, C.ink2);
      paragraph(explanation + " " + when, m, y + size(45, 43), W, size(13, 12), C.ink2);
    }

    // 5. Выбор способа выплаты отделён от гарантий и условий расторжения.
    function payoutOptions() {
      page();
      const left = [
        ["Единовременно", "Через 15 лет участия можно получить всю сумму сразу, если это предусмотрено договором. Раньше, с 55 лет для женщин и 60 лет для мужчин, это возможно, если расчётная пожизненная выплата в месяц меньше 10 % прожиточного минимума пенсионера в России."],
        ["Ежемесячно", "Через 15 лет участия или по достижении 55 лет для женщин и 60 лет для мужчин, в зависимости от того, что наступит раньше, можно выбрать выплаты на срок от 5 лет или пожизненно."],
        ["В особых ситуациях", "При потере кормильца или дорогостоящем лечении из утверждённого перечня можно обратиться за выплатой досрочно."]
      ];
      const protection = [
        ["До 2,8 млн ₽ в одном фонде", "При гарантийном случае Агентство по страхованию вкладов защищает накопления по всем вашим договорам в одном фонде. Лимит растёт на сумму господдержки и переведённых пенсионных накоплений. После назначения выплат правила меняются."],
        ["Правопреемство", "В случае смерти участника остаток средств могут получить правопреемники. После назначения пожизненных выплат это правило не действует."],
        ["Досрочное расторжение", "Фонд рассчитает выкупную сумму по договору. Она может быть меньше ваших взносов. Возможна потеря господдержки и налоговых льгот."]
      ];
      const blocks = [left, protection], titles = ["Как получить деньги", "Что защищает ваши деньги"];
      if (phone) {
        let y = 81;
        blocks.forEach((items, j) => {
          label(titles[j], m, y, W, 22, true);
          y += 33;
          items.forEach(([key, note], i) => {
            if (i) rule(y - 8);
            text(key, m, y, 14, true, i ? C.ink2 : C.blue);
            y = paragraph(note, m, y + 20, W, 11.6, C.muted, false, 1.27) + 17;
          });
          y += 5;
        });
      } else {
        art("protection", right - 83, 78, 83);
        blocks.forEach((items, j) => {
          const x = j ? X2 : m;
          label(titles[j], x, 111, j ? HW - 83 : HW, 20, true);
          items.forEach(([key, note], i) => {
            const y = [167, 327, 457][i];
            rule(y, x, HW);
            text(key, x, y + 17, 18, true, i ? C.ink2 : C.blue);
            paragraph(note, x, y + 46, HW - 5, 13);
          });
        });
      }
    }

    function button(title, x, y, width, url, primary) {
      const h = size(51, 49);
      box(x, y, width, h, 11, primary ? C.blue : C.card);
      text(title, x + width / 2, y + 16, size(18, 16), true, primary ? C.white : C.blue, "center");
      doc.link(x, y, width, h, {url});
    }
    function qr(x, y, side) {
      const cell = side / (code.rows.length + 8);
      fill(C.white);
      doc.rect(x, y, side, side, "F");
      fill(C.ink);
      code.rows.forEach((row, i) => {
        for (let j = 0; j < row.length; j++) {
          if (row[j] === "1") doc.rect(x + (j + 4) * cell, y + (i + 4) * cell, cell + 0.06, cell + 0.06, "F");
        }
      });
      doc.link(x, y, side, side, {url: code.url});
    }

    // 6. Заявка и возврат в калькулятор — единственные внешние действия.
    function start() {
      page();
      const col = phone ? W : HW;
      text("Начните сейчас", m, size(104, 89), size(36, 30), true);
      paragraph("Войдите через Госуслуги, проверьте анкету и условия договора. После подписания внесите " + first + ".",
        m, size(162, 145), col, size(15, 14), C.ink2);
      button("Оформить через Госуслуги", m, size(244, 224), col, contractUrl, true);
      if (phone) {
        button("Вернуться к калькулятору", m, 283, col, code.url, false);
      } else {
        art("contract", X2 + 88, 85, 193);
        box(X2, 302, HW, 126, 14, C.card);
        qr(X2 + 5, 308, 114);
        text("Расчёт на телефоне", X2 + 128, 326, 17, true, C.ink2);
        paragraph("Наведите камеру на код или нажмите на него, чтобы открыть свой расчёт.",
          X2 + 128, 356, HW - 143, 12.5);
      }
      text("8 800 700-85-85", m, size(322, 360), size(23, 22), true, C.ink2);
      text("Звонок по России бесплатный", m, size(355, 392), 12, false, C.muted);
      const family = "Поделитесь планом с близкими. Каждый взрослый может заключить свой договор долгосрочных сбережений. При соблюдении условий господдержка — до 36 000 ₽ в год на человека по всем его договорам.";
      paragraph(family, m, size(386, 431), col, size(12, 12.6), C.ink2);
      const y = size(466, 556);
      rule(y);
      label("Расчёт предварительный, доход не гарантирован", m, y + 16, W, size(15, 13), true);
      const profile = (D.sex === "m" ? "Мужчина" : "Женщина") + ", " + D.age + NB +
        D.plural(D.age, ["год", "года", "лет"]) + ". Среднемесячный доход " + income + ". ";
      const assumption = "Для примера взята доходность " + rate + " годовых без поправки на инфляцию. Господдержка рассчитана на первые 10 лет при взносах от 2 000 ₽ в год. ";
      const ndfl = D.reinvest ? "В расчёте возврат НДФЛ по ставке 13 % снова вносится на счёт. Общая база вычета — до 400 000 ₽ в год. Возврат зависит от права на вычет и уплаченного налога." :
        "Возврат НДФЛ в расчёт не включён.";
      paragraph(profile + assumption + ndfl, m, y + size(41, 40), W, size(11, 11.4), C.muted, false, 1.3);
      paragraph("АО «НПФ ГАЗФОНД пенсионные накопления» · Лицензия Банка России № 430",
        m, size(562, 728), W, size(10.5, 10), C.ink2);
    }

    cover();
    sources();
    actions();
    timeline();
    payoutOptions();
    start();
    if (doc.getNumberOfPages() !== pages) throw new Error("PDF");
    return doc.output("blob");
  };
})();
