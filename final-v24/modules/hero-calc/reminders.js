// Общее расписание для календарей и файла iCalendar в местном времени пользователя.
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

  var actions = [
    ["Проверить план накоплений по ПДС", "Проверьте, подходит ли вам ежемесячный взнос. Его можно изменить в калькуляторе.", "#calc"],
    ["Оформить договор ПДС и внести взнос", "Если условия вам подходят, проверьте договор и внесите первый взнос. Если уже внесли его, проверьте зачисление.", "#go"],
    ["Проверить зачисление взноса в ПДС", "Проверьте в личном кабинете фонда, поступили ли деньги на счёт. Дата зачисления определяет, за какой год учтут взнос.", "#go"]
  ];

  function endTime(start) { return new Date(start.getTime() + 30 * 60000); }
  function utc(d) { return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z"; }

  function calendar(now, events, plan) {
    // План формируется из чисел калькулятора, без ссылок и управляющих символов.
    if (typeof plan !== "string" || plan.length > 1024 || /[\x00-\x09\x0b-\x1f\x7f]|https?:|www\.|[\u2028\u2029]/i.test(plan)) {
      throw new Error("Некорректный план");
    }
    if (events.length !== 3 || !events.every((d, i) => d > (events[i - 1] || now) && d - now < 8 * 86400000)) {
      throw new Error("Некорректные даты");
    }
    var stamp = utc(now);
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GAZFOND PN//PDS//RU", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    events.forEach(function (start, i) {
      var action = actions[i], url = PdsGuard.page + action[2];
      var end = endTime(start);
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

  // Внешний календарь получает описание задачи без сумм и параметров личного плана.
  function eventLink(provider, start, action) {
    var end = endTime(start);
    var text = action[1] + "\n\n" + PdsGuard.page + action[2];
    var url;
    if (provider === "google") {
      url = new URL("https://calendar.google.com/calendar/render");
      url.search = new URLSearchParams({
        action: "TEMPLATE", text: action[0], dates: utc(start) + "/" + utc(end), details: text
      });
    } else {
      url = new URL("https://outlook.live.com/calendar/0/deeplink/compose");
      url.search = new URLSearchParams({
        path: "/calendar/action/compose", rru: "addevent", subject: action[0],
        startdt: start.toISOString(), enddt: end.toISOString(), body: text
      });
    }
    return url.href;
  }

  function picker(choose) {
    var dialog = document.createElement("dialog");
    if (typeof dialog.showModal !== "function") return null;
    dialog.className = "pds-calendar";
    dialog.setAttribute("aria-labelledby", "pds-calendar-title");
    dialog.setAttribute("aria-describedby", "pds-cal-note");
    dialog.innerHTML =
      '<div class="pds-cal-head">' +
      '<button type="button" class="pds-cal-back" aria-label="Назад" hidden>‹</button>' +
      '<h2 id="pds-calendar-title" tabindex="-1" autofocus></h2>' +
      '<button type="button" class="pds-cal-close" aria-label="Закрыть">×</button></div>' +
      '<button type="button" class="pds-cal-device" hidden>' +
      '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/></svg>' +
      'Добавить 3 напоминания</button>' +
      '<p id="pds-cal-note"></p>' +
      '<div class="pds-cal-events"></div>' +
      '<div class="pds-cal-providers" role="group" aria-label="Другие календари">' +
      '<button type="button">Google Календарь</button>' +
      '<button type="button">Outlook</button></div>' +
      '<div class="pds-cal-all"><h3>Все три события сразу</h3>' +
      '<button type="button" class="pds-cal-ics">Скачать файл .ics</button></div>';

    var apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var compact = matchMedia("(max-width: 48rem), (pointer: coarse) and (max-width: 64rem)");
    var mobile, provider;
    var heading = dialog.querySelector("h2");
    var back = dialog.querySelector(".pds-cal-back");
    var device = dialog.querySelector(".pds-cal-device");
    var note = dialog.querySelector("#pds-cal-note");
    var group = dialog.querySelector(".pds-cal-providers");
    var providers = group.querySelectorAll("button");
    var list = dialog.querySelector(".pds-cal-events");
    var all = dialog.querySelector(".pds-cal-all");
    var labels = ["Проверить план накоплений", "Оформить договор и внести взнос", "Проверить зачисление взноса"];
    var times = labels.map(function () { return document.createElement("time"); });

    // В календарь устройства передаём одно расписание. В веб-календарях
    // пользователь выбирает событие только после выбора сервиса.
    function show(view) {
      var overview = mobile && !view;
      provider = view;
      dialog.dataset.view = !mobile ? "desktop" : overview ? "device" : "web";
      heading.textContent = !mobile ? "Добавить в календарь" : overview ? "Календарь устройства" :
        providers[view === "google" ? 0 : 1].textContent;
      back.hidden = !mobile || overview;
      device.hidden = !overview;
      group.hidden = all.hidden = mobile && !overview;
      all.querySelector("h3").hidden = mobile;
      note.textContent = overview
        ? "Подтвердите добавление всех трёх событий в календаре. Время местное."
        : "Выберите событие и подтвердите его в календаре. Время местное.";
      dialog.insertBefore(group, mobile ? all : note);
      group.setAttribute("aria-label", mobile ? "Другие календари" : "Календарь");
      providers.forEach(function (button, i) {
        if (mobile) button.removeAttribute("aria-pressed");
        else button.setAttribute("aria-pressed", String(provider === (i === 0 ? "google" : "outlook")));
      });
      list.replaceChildren();
      labels.forEach(function (label, i) {
        var row = document.createElement(overview ? "div" : "button");
        if (!overview) {
          row.type = "button";
          row.onclick = function (e) { choose(e, provider, i); };
        }
        row.append(times[i], document.createTextNode(label));
        list.append(row);
      });
      dialog.scrollTop = 0;
    }
    function isMobile() {
      return compact.matches || apple || /Android/.test(navigator.userAgent);
    }
    function prepare() {
      mobile = isMobile();
      show(mobile ? null : "google");
    }
    compact.addEventListener("change", function () {
      if (dialog.open && mobile !== isMobile()) prepare();
    });
    providers.forEach(function (button, i) {
      button.onclick = function () {
        show(i === 0 ? "google" : "outlook");
        if (mobile) heading.focus();
        else button.focus({ preventScroll: true });
      };
    });
    back.onclick = function () {
      var origin = providers[provider === "google" ? 0 : 1];
      show(null);
      origin.focus({ preventScroll: true });
    };
    device.onclick = function (e) { choose(e, apple ? "apple" : "device"); };
    dialog.querySelector(".pds-cal-ics").onclick = function (e) { choose(e, "ics"); };
    dialog.querySelector(".pds-cal-close").onclick = function () { dialog.close(); };
    dialog.addEventListener("click", function (e) {
      if (e.target !== dialog) return;
      var box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
    });
    document.body.append(dialog);
    return { dialog: dialog, times: times, prepare: prepare };
  }

  function init(options) {
    var format = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    var timer, lastMonth, trigger, saveFile, awaitingChoice = false;
    var menu = picker(function (event, cal, index) {
      if (!event.isTrusted || !menu.dialog.open) return;
      awaitingChoice = false;
      try {
        PdsGuard.validate(options.state);
        var schedule = refresh();
        if (cal === "ics" || cal === "apple" || cal === "device") {
          saveFile(calendar(schedule.now, schedule.events, options.plan()), cal !== "ics");
          if (cal === "ics") menu.dialog.close();
        } else {
          window.open(eventLink(cal, schedule.events[index], actions[index]), "_blank", "noopener,noreferrer");
        }
        options.selected(trigger, cal === "device" ? "ics" : cal);
      } catch (error) {
        menu.dialog.close();
        options.failed(trigger);
      }
    });
    if (menu) menu.dialog.addEventListener("close", function () {
      if (awaitingChoice && options.cancelled) options.cancelled(trigger);
      awaitingChoice = false;
    });
    if (menu) document.querySelectorAll("[data-remind]").forEach(function (btn) {
      btn.setAttribute("aria-haspopup", "dialog");
    });
    function refresh() {
      var now = new Date(), events = dates(now);
      if (menu) menu.times.forEach(function (time, i) {
        time.dateTime = events[i].toISOString();
        time.textContent = format.format(events[i]);
      });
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
      if (options.started) options.started(btn);
      var schedule = refresh();
      PdsGuard.validate(options.state);
      if (!menu) {
        save(calendar(schedule.now, schedule.events, options.plan()));
        options.selected(btn, "ics");
        return;
      }
      trigger = btn;
      saveFile = save;
      menu.prepare();
      menu.dialog.showModal();
      awaitingChoice = true;
    }, options.failed);
    refresh();
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });
  }

  return Object.freeze({ init: init });
})();
