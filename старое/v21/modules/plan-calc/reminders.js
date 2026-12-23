// Один файл iCalendar для трёх событий в местном времени пользователя.
const PdsReminders = (function () {
  "use strict";

  function dates(now) {
    function at(days, h, m) {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, m);
    }
    var evening = at(0, 19, 30);
    var first = evening > now ? evening : at(1, 19, 30);
    var saturday = at((6 - now.getDay() + 7) % 7, 12, 0);
    var thirdDay = at(3, 19, 30);
    return [first, saturday > first && saturday < thirdDay ? saturday : thirdDay, at(7, 19, 30)];
  }

  function pad(n) { return String(n).padStart(2, "0"); }
  function local(d) {
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" + pad(d.getHours()) + pad(d.getMinutes()) + "00";
  }
  function escapeText(text) {
    return text.replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/[,;]/g, "\\$&");
  }

  // RFC 5545: переносим длинные строки по границам символов, считаем байты UTF-8.
  function fold(line) {
    var row = "", bytes = 0;
    for (var ch of line) {
      var code = ch.codePointAt(0);
      var length = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
      if (bytes + length > 75) { row += "\r\n "; bytes = 1; }
      row += ch;
      bytes += length;
    }
    return row;
  }

  function calendar(now, events, plan) {
    // План формируется из чисел калькулятора, без ссылок и управляющих символов.
    if (typeof plan !== "string" || plan.length > 1024 || /[\x00-\x09\x0b-\x1f\x7f]|https?:|www\.|[\u2028\u2029]/i.test(plan)) {
      throw new Error("Некорректный план");
    }
    if (events.length !== 3 || !events.every((d, i) => d > (events[i - 1] || now) && d - now < 8 * 86400000)) {
      throw new Error("Некорректные даты");
    }
    var stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    var actions = [
      ["Проверить план накоплений по ПДС", "Проверьте, подходит ли вам ежемесячный взнос. Его можно изменить в калькуляторе.", "#calc"],
      ["Оформить договор ПДС и внести взнос", "Если условия вам подходят, проверьте договор и внесите первый взнос. Если уже внесли его, проверьте зачисление.", "#go"],
      ["Проверить зачисление взноса в ПДС", "Проверьте в личном кабинете фонда, поступили ли деньги на счёт. Дата зачисления определяет, за какой год учтут взнос.", "#go"]
    ];
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GAZFOND PN//PDS//RU", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    events.forEach(function (start, i) {
      var action = actions[i], url = PdsGuard.page + action[2];
      var end = new Date(start.getTime() + 30 * 60000);
      var description = [action[1], plan, (i ? "Условия и оформление" : "Калькулятор ПДС") + "\n" + url,
        "Это предварительный расчёт. Доходность 10 % годовых приведена для примера. Доход не гарантирован.\nАО «НПФ ГАЗФОНД пенсионные накопления»."].join("\n\n");
      lines.push("BEGIN:VEVENT", "UID:pds-" + now.getTime() + "-" + i + "@gazfond-pn.ru", "DTSTAMP:" + stamp,
        "DTSTART:" + local(start), "DTEND:" + local(end), "SUMMARY:" + escapeText(action[0]),
        "DESCRIPTION:" + escapeText(description), "URL:" + url, "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "TRIGGER:PT0S", "ACTION:DISPLAY", "DESCRIPTION:" + escapeText(action[0]),
        "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  function init(options) {
    var format = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    var timer, lastMonth;
    function refresh() {
      var now = new Date(), events = dates(now);
      var label = events.map(function (d) { return format.format(d); }).join(" · ");
      document.querySelectorAll("[data-schedule]").forEach(function (el) { el.textContent = label; });
      var month = now.getFullYear() * 12 + now.getMonth();
      if (lastMonth !== month) {
        lastMonth = month;
        options.monthChanged(now);
      }
      var midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      clearTimeout(timer);
      timer = setTimeout(refresh, Math.min(+midnight, +events[0]) - now.getTime() + 100);
      return { now: now, events: events };
    }
    PdsGuard.initCalendar(function (btn, save) {
      var schedule = refresh();
      PdsGuard.validate(options.state);
      save(calendar(schedule.now, schedule.events, options.plan()));
      options.downloaded(btn);
    }, options.failed);
    refresh();
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  }

  return Object.freeze({ init: init });
})();
