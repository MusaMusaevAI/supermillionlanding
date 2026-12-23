// Данные расчёта остаются во фрагменте ссылки и не попадают в запрос к серверу.
const PdsPlanLinks = (function () {
  "use strict";
  const rates = [1, 0.5, 0.25];
  const pattern = /^#calc\/k(\d{3,6})\/e([123])\/s([12])\/a(\d{2})\/g(\d{6,8})\/f(\d{1,6})\/r([01])\/m([01])\/y(\d{1,2})\/d(20\d{2})(0[1-9]|1[012])$/;

  function encode(s, year) {
    PdsGuard.validate(s);
    return "#calc/k" + s.monthly + "/e" + (rates.indexOf(s.k) + 1) + "/s" + (s.sex === "f" ? 1 : 2) +
      "/a" + s.age + "/g" + s.target + "/f" + s.first + "/r" + Number(s.reinvest) +
      "/m" + Number(s.mode === "term") + "/y" + s.years + "/d" + year + String(s.startMonth + 1).padStart(2, "0");
  }

  function decode(code) {
    const m = pattern.exec(code);
    if (!m) return null;
    const state = {
      monthly: +m[1], k: rates[+m[2] - 1], sex: m[3] === "1" ? "f" : "m", age: +m[4],
      target: +m[5], first: +m[6], reinvest: m[7] === "1", mode: m[8] === "1" ? "term" : "monthly",
      years: +m[9], startMonth: +m[11] - 1
    };
    const year = +m[10];
    try {
      return encode(state, year) === code ? { state, year } : null;
    } catch (error) { return null; }
  }

  function tags(medium) {
    return "utm_source=plan_pdf&utm_medium=" + medium + "&utm_campaign=" + PdsGuard.campaign;
  }

  function create(state, year, phone) {
    const code = encode(state, year);
    if (!decode(code)) throw new Error("Некорректные параметры плана");
    return PdsGuard.page + code + "?" + tags(phone ? "link" : "qr");
  }

  // До запуска Метрики переносим только согласованные UTM в строку запроса.
  // История этой вкладки позволяет обновить страницу без потери расчёта.
  function read() {
    const hash = location.hash;
    if (!hash.startsWith("#calc/")) {
      const previous = hash === "#calc" && history.state && history.state.pdsPlan;
      return typeof previous === "string" ? decode(previous) : null;
    }
    const [code, incoming] = hash.length <= 180 ? hash.split(/\?(.*)/s) : [""];
    // Старые PDF принимаем только с точным набором меток. В отчёт идёт текущая кампания.
    const legacy = ["qr", "link"].find(medium => incoming === tags(medium) + "_v23");
    const query = legacy ? tags(legacy) : incoming;
    const plan = (!query || query === tags("qr") || query === tags("link")) && decode(code);
    // Только свежий переход. Повторная загрузка #calc читает историю без medium.
    if (plan) plan.medium = !query ? "unknown" : query === tags("qr") ? "qr" : "link";
    const url = new URL(location.href);
    url.hash = "calc";
    if (plan && query) {
      new URLSearchParams(query).forEach((value, key) => url.searchParams.set(key, value));
    }
    try { history.replaceState({ pdsPlan: plan ? code : null }, "", url); }
    catch (error) { /* В ограниченном iframe расчёт работает без замены адреса. */ }
    return plan || { invalid: true };
  }

  let linked = read();
  function keepMonth(now) {
    if (!linked || linked.invalid) return false;
    const same = linked.year === now.getFullYear() && linked.state.startMonth === now.getMonth();
    document.getElementById("planOrigin").hidden = same;
    return true;
  }

  function mount(opts) {
    const { state, ui, pressed, rangeUi, setGoal, setMonthly, setCalendar, plural, rub } = opts;
    const notice = document.getElementById("planOrigin");
    const reset = notice.querySelector("button");
    const defaults = { ...state };
    function apply(plan) {
      if (!plan) return;
      // При второй ссылке в той же вкладке нельзя оставлять часть первого плана.
      linked = plan.invalid ? null : plan;
      const start = linked ? new Date(plan.year, plan.state.startMonth, 1) : opts.today();
      setCalendar(start);
      Object.assign(state, linked ? plan.state : defaults, { startMonth: start.getMonth() });
      const custom = ![500000, 1000000, 2000000].includes(state.target);
      pressed(ui.mode, "data-mode", state.mode);
      ui.fieldMonthly.hidden = state.mode !== "monthly";
      ui.fieldTerm.hidden = state.mode !== "term";
      pressed(ui.goalSeg, "data-v", custom ? "custom" : state.target);
      ui.goalCustom.hidden = !custom;
      ui.goalNum.value = state.target;
      setGoal(state.target);
      setMonthly(state.monthly);
      pressed(ui.first, "data-v", state.first);
      if (ui.firstOut) ui.firstOut.textContent = state.first ? rub(state.first) : "без стартового";
      pressed(ui.sex, "data-sex", state.sex);
      pressed(ui.income, "data-k", state.k);
      ui.reinvest.checked = state.reinvest;
      ui.age.value = state.age;
      ui.ageOut.textContent = state.age + " " + plural(state.age, ["год", "года", "лет"]);
      ui.years.value = state.years;
      ui.yearsOut.textContent = state.years + " " + plural(state.years, ["год", "года", "лет"]);
      rangeUi(ui.age);
      rangeUi(ui.years);
      if (!linked) {
        notice.hidden = true;
        notice.querySelector("span").textContent = "";
        opts.showResult(false);
        if (opts.onLink) opts.onLink(null);
        opts.say("Ссылка повреждена. Проверьте параметры расчёта.");
        return;
      }
      notice.querySelector("span").textContent = "Начало расчёта в PDF — " +
        start.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
      keepMonth(opts.today());
      opts.showResult();
      if (plan.medium && opts.onLink) opts.onLink(plan.medium);
      // После перезагрузки браузер может восстановить старую прокрутку уже после первой отрисовки.
      const show = () => requestAnimationFrame(() => {
        if (location.hash === "#calc" || location.hash.startsWith("#calc/")) {
          document.getElementById("calc").scrollIntoView({ behavior: "instant" });
        }
      });
      if (document.readyState === "complete") show();
      else window.addEventListener("pageshow", show, { once: true });
    }
    reset.addEventListener("click", () => {
      linked = null;
      notice.hidden = true;
      try { history.replaceState({ pdsPlan: null }, "", location.href); } catch (error) {}
      opts.updateMonth();
    });
    window.addEventListener("hashchange", () => {
      if (location.hash.startsWith("#calc/")) apply(read());
    });
    apply(linked);
  }

  return Object.freeze({ create, keepMonth, mount });
})();
