// Общая политика выгрузок лендинга и встраиваемых калькуляторов.
const PdsGuard = (function () {
  "use strict";
  const script = document.currentScript;
  const root = new URL(".", script.src);
  const profile = script.dataset.profile;
  // Тестовая публикация в GitHub Pages возвращает в v23. В продакшене путь версии не нужен.
  const production = "https://million.gazfond-pn.ru/";
  const preview = "https://million.gazfond-pn.com/v23/";
  const page = root.href.startsWith(preview) ? preview : production;
  const campaign = "pds_million_v23";
  const contract = "https://contract-pds.gazfond-pn.ru/?u=nakopimillion&utm_source=landing_million&utm_medium=";
  const pdfContract = contract + "pdf&utm_campaign=" + campaign;
  // Обновляется из проверенных локальных файлов скриптом _checks/build.py.
  const integrity = Object.freeze({
    "media/pdf/art/checklist.webp": "sha384-rnG8gVY+bUNuwyypqj/hdl+hPWaQwMtOnmRub1BK/S+iIKHFy/gufsWQso/DIsF2",
    "media/pdf/art/contract.webp": "sha384-cCu4OIvyKR30VVIzGbnLScVYY3CRP2yiXTm1KNTB/XfBLapGWrC0oTJz5iscLgC8",
    "media/pdf/art/dates.webp": "sha384-SXQ81sVgDvToGQzZ6IYeK734x4d50vyq1fJFUcPG6qPwPEl3ValYZA5DpikUqWv+",
    "media/pdf/art/goal.webp": "sha384-c6oIJ6iWy89Q0bC7UCA2Pb4TPSledo4Nj33mH2mzr+1m3VXuYsdMj1ipisSNdcWO",
    "media/pdf/art/map.webp": "sha384-wSOhtIj10xoNOje/3sUJKxQhWDk0InjS0TUIi3i/Wr4PMZTGRK/5dq3Z6hGs9y88",
    "media/pdf/art/protection.webp": "sha384-SylrvljegHgI5xzuadd1TjRqlkLmUgL+PAc4MelNBStlRnTivvHrwgTAYP4AixME",
    "media/pdf/art/scenarios.webp": "sha384-iff/XiNILvlQ88ZIFWLtcblIuz2iQood5nM5DPj3N0JGYa4LpikU0QikBDmGfwdx",
    "media/pdf/art/sources.webp": "sha384-cbIG3PMMuNkA0oXPs/A0Oh9e2UMqETcOMFXWhMcJjTyXgC0uc9u+0B8IE1rXtkd0",
    "media/pdf/art/time.webp": "sha384-c8fozRvOSt3QFUrVVUKAa2OHLf9d2S3C55DpaeUB5F6BEbpHjqEr3z0Sv34I7zyE",
    "media/pdf/font-inter-500.js": "sha384-Ary8AIJRIL9w3+jLUAuNK+5TrkQMO8lMd7qf7ENuLtxggFUXPWY9lSTl4xCXZd2/",
    "media/pdf/font-inter-700.js": "sha384-jT+N+GBc+lYB3rU5mVFWTO9PMwuHVxvhRqj03CC2MGT0Xq8KSiNs0UZcQEoXmvjs",
    "media/pdf/font-inter-display-500.js": "sha384-cvxNdzZ/U/im2p5Z6lzuklLSq3TGBkIVGoVX+oBY8ea2p8VOUk+Mu+fTEK+Xvksx",
    "media/pdf/font-inter-display-700.js": "sha384-7Iy9ZiBZdE1zNEkSK2tYLFLnKfNQhzn+eUPW2pAOMacBs9wllOSrWGnbvCEU1jKF",
    "media/pdf/jspdf.umd.min.js": "sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3",
    "media/pdf/plan-pdf.js": "sha384-HadwikzM20EGZIXuaPwpe5ZNt/KweJ5/arfoPOY8o1v/csLQpritbiNmB1EUwnRe",
    "media/pdf/qrcode.min.js": "sha384-KUkTC4/k14BY4fH4LfeuHJWk8JzSpPEnTWOlmxl0CzBTr6hll7eRZvho+I93TyMJ",
    "kit/assets/logo/gf-logo-blue.png": "sha384-udedrY/BwFLc/wsxbPwBSekAU2l/Q2ppXolahFMTcUSg/Rr+DWyDNlP9ndinQj3x",
    "img/gf-logo-blue.png": "sha384-udedrY/BwFLc/wsxbPwBSekAU2l/Q2ppXolahFMTcUSg/Rr+DWyDNlP9ndinQj3x"
  });
  const check = ok => { if (!ok) throw new Error("Проверка выгрузки не пройдена"); };
  check(["landing", "plan", "hero"].includes(profile) && root.origin === location.origin);

  // Адрес каждой кнопки определяет её место на странице. Не берём URL из строки запроса.
  const media = {
    landing: { hero: "hero", steps: "steps", calc: "calc", go: "go", mbar: "mbar" },
    plan: { calc: "widget_plan" }, hero: { hero: "widget_hero" }
  }[profile];
  const buttons = new Map();
  for (const a of document.querySelectorAll('a[data-goal="cta_contract"]')) {
    const medium = media[a.dataset.pos];
    if (typeof medium !== "string") { a.removeAttribute("href"); continue; }
    buttons.set(a, contract + medium + "&utm_campaign=" + campaign);
  }
  for (const a of document.querySelectorAll("a[data-plan-link]")) buttons.set(a, page + "#calc");
  for (const a of document.querySelectorAll("a[data-legal-link]")) buttons.set(a, page + "#legal");
  for (const a of document.querySelectorAll('a[data-goal="calc_detail_open"]:not([data-plan-link])')) buttons.set(a, "#calc");
  for (const a of document.querySelectorAll('a[data-goal="call"]')) buttons.set(a, "tel:88007008585");

  function enforce(a, url) {
    if (a.getAttribute("href") !== url) a.setAttribute("href", url);
    if (a.hasAttribute("download")) a.removeAttribute("download");
    if (a.hasAttribute("ping")) a.removeAttribute("ping");
    const target = url.startsWith(page + "#") ? "_top" : url.startsWith(contract) ? "_blank" : "_self";
    if (a.target !== target) a.target = target;
    if (target === "_blank" && a.rel !== "noopener") a.rel = "noopener";
  }
  const observer = new MutationObserver(records => {
    for (const {target} of records) enforce(target, buttons.get(target));
  });
  buttons.forEach((url, a) => {
    enforce(a, url);
    observer.observe(a, { attributes: true, attributeFilter: ["href", "target", "rel", "download", "ping"] });
  });
  function checkButton(event) {
    const a = event.target.closest("a");
    if (!a) return;
    if (buttons.has(a)) enforce(a, buttons.get(a));
    else if (a.matches('[data-goal="cta_contract"], [data-plan-link], [data-legal-link], [data-goal="calc_detail_open"], [data-goal="call"]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  for (const event of ["click", "auxclick", "contextmenu"]) document.addEventListener(event, checkButton, true);

  function validate(state) {
    const between = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
    check(between(state.monthly, 500, 500000) && state.monthly % 100 === 0);
    if (profile === "hero") return;
    check(between(state.age, 18, 70) && between(state.years, 2, 15) && between(state.target, 100000, 50000000));
    check(["monthly", "term"].includes(state.mode) && ["m", "f"].includes(state.sex));
    check([0, 10000, 50000, 100000].includes(state.first) && [1, 0.5, 0.25].includes(state.k));
    check(typeof state.reinvest === "boolean" && between(state.startMonth, 0, 11));
  }

  // Одна операция на все кнопки одного типа. Программные клики не создают файлов.
  const bound = new Set();
  function bind(selector, action, onError) {
    if (bound.has(selector)) return;
    bound.add(selector);
    let busy = false, next = 0;
    for (const button of document.querySelectorAll(selector)) {
      button.addEventListener("click", async event => {
        if (!event.isTrusted || busy || performance.now() < next) return;
        busy = true;
        next = performance.now() + 1500;
        button.setAttribute("aria-busy", "true");
        try { await action(button); }
        catch (error) { onError(button); }
        finally { busy = false; button.removeAttribute("aria-busy"); }
      });
    }
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    // Отсоединённая ссылка не попадает в DOM и в обработчики целей.
    try { link.click(); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
  }

  function saveCalendar(text, preview) {
    check(typeof text === "string" && text.length <= 16000);
    const unfolded = text.replace(/\r\n /g, "");
    const lines = unfolded.split("\r\n");
    check(lines[0] === "BEGIN:VCALENDAR" && lines[lines.length - 2] === "END:VCALENDAR" && lines[lines.length - 1] === "");
    const fields = ["BEGIN", "VERSION", "PRODID", "CALSCALE", "METHOD"];
    const event = ["BEGIN", "UID", "DTSTAMP", "DTSTART", "DTEND", "SUMMARY", "DESCRIPTION", "URL",
      "TRANSP", "BEGIN", "TRIGGER", "ACTION", "DESCRIPTION", "END", "END"];
    const schema = fields.concat(event, event, event, "END");
    check(lines.length === schema.length + 1);
    schema.forEach((key, i) => check(lines[i].startsWith(key + ":") && !/[\x00-\x1f\x7f]/.test(lines[i])));
    ["#calc", "#go", "#go"].forEach((hash, i) => {
      const row = fields.length + i * event.length;
      check(lines[row] === "BEGIN:VEVENT" && lines[row + 14] === "END:VEVENT");
      check(lines[row + 9] === "BEGIN:VALARM" && lines[row + 11] === "ACTION:DISPLAY" && lines[row + 13] === "END:VALARM");
      check(lines[row + 7] === "URL:" + page + hash);
      const urls = lines[row + 6].match(/https?:[^\s\\]+/gi) || [];
      check(urls.length === 1 && urls[0] === page + hash);
    });
    const blob = new Blob([text], {type: "text/calendar;charset=utf-8"});
    if (!preview) return download(blob, "napominanie-pds.ics");
    // Браузер может передать календарь системному просмотрщику без атрибута download.
    const url = URL.createObjectURL(blob);
    try { window.open(url, "_blank", "noopener,noreferrer"); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
  }

  // Шаблон и библиотека проходят SRI до исполнения.
  const scripts = new Map();
  function loadScript(name) {
    const path = "media/pdf/" + name + ".js";
    check(integrity[path] && "integrity" in script);
    if (!scripts.has(path)) {
      const ready = new Promise((resolve, reject) => {
        const tag = document.createElement("script");
        tag.integrity = integrity[path];
        tag.crossOrigin = "anonymous";
        tag.src = new URL(path, root).href;
        tag.onload = () => resolve();
        tag.onerror = () => { scripts.delete(path); tag.remove(); reject(new Error("PDF")); };
        document.head.appendChild(tag);
      });
      scripts.set(path, ready);
    }
    return scripts.get(path);
  }

  async function asset(path) {
    check(integrity[path] && "integrity" in Request.prototype);
    const response = await fetch(new URL(path, root), {
      mode: "same-origin", redirect: "error", integrity: integrity[path], credentials: "omit"
    });
    check(response.ok);
    return response;
  }

  // Сохранённые в старом формате шрифты читаем как данные, без выполнения JS.
  async function font(name) {
    const response = await asset("media/pdf/" + name + ".js");
    const match = /^window\.__PDF_(?:FONT|DISPLAY)_(?:500|700)="([A-Za-z0-9+/]+={0,2})";\s*$/.exec(await response.text());
    check(match && match[1].length > 100000);
    return match[1];
  }

  async function image(name) {
    const logo = name === "logo";
    const path = logo ? (profile === "plan" ? "img/gf-logo-blue.png" : "kit/assets/logo/gf-logo-blue.png")
      : "media/pdf/art/" + name + ".webp";
    const response = await asset(path);
    const url = URL.createObjectURL(await response.blob());
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const canvas = document.createElement("canvas");
      const max = logo ? 420 : name === "goal" ? 418 : 256;
      const scale = Math.min(1, max / im.naturalWidth);
      canvas.width = Math.round(im.naturalWidth * scale);
      canvas.height = Math.round(im.naturalHeight * scale);
      canvas.getContext("2d").drawImage(im, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL(logo ? "image/png" : "image/jpeg", 0.94);
    } finally { URL.revokeObjectURL(url); }
  }

  let template;
  async function loadTemplate() {
    const img = {};
    const names = ["logo", "goal", "sources", "map", "checklist", "protection", "contract"];
    const [fonts] = await Promise.all([
      Promise.all(["font-inter-500", "font-inter-700", "font-inter-display-500", "font-inter-display-700"].map(font)),
      loadScript("jspdf.umd.min"),
      loadScript("plan-pdf"),
      loadScript("qrcode.min"),
      ...names.map(async name => { img[name] = await image(name); })
    ]);
    return Object.freeze({ img: Object.freeze(img), fonts: Object.freeze(fonts), jsPDF: window.jspdf.jsPDF });
  }

  // Кешируются только шрифты и иллюстрации. У каждой выгрузки своя ссылка.
  function planQr(url, phone) {
    if (phone) return Object.freeze({ url });
    const qr = newPlanQr(0, "M");
    qr.addData(url, "Byte");
    qr.make();
    const side = qr.getModuleCount();
    check(Number.isInteger(side) && side >= 21 && side <= 57 && side % 4 === 1);
    const rows = Array.from({ length: side }, (_, y) =>
      Array.from({ length: side }, (_, x) => qr.isDark(y, x) ? "1" : "0").join(""));
    return Object.freeze({ url, rows: Object.freeze(rows) });
  }

  // Инварианты собственного шаблона jsPDF. Сторонние PDF не принимаются.
  async function verifyPdf(blob, qrUrl) {
    check(blob instanceof Blob && blob.type === "application/pdf" && blob.size >= 10000 && blob.size <= 8 * 1024 * 1024);
    // Учитываем только структуру документа. Сжатые рисунки и шрифты могут содержать любые байты.
    const pdf = new TextDecoder("latin1").decode(await blob.arrayBuffer())
      .replace(/\nstream\n[\s\S]*?\nendstream/g, "");
    check(pdf.startsWith("%PDF-") && pdf.trimEnd().endsWith("%%EOF"));
    check((pdf.match(/\/Type\s*\/Page\b/g) || []).length === 6);
    // Единственное штатное действие jsPDF при открытии — показать первую страницу по ширине.
    const structure = pdf.replace("/OpenAction [3 0 R /FitH null]", "");
    check(!/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|SubmitForm|GoToR|RichMedia)\b/.test(structure));
    check((pdf.match(/\/Subtype\s*\/Link\b/g) || []).length === 2);
    const links = Array.from(pdf.matchAll(/\/S\s*\/URI\s*\/URI\s*\(([^()]*)\)/g), match => match[1]);
    check(links.length === 2 && links[0] === pdfContract && links[1] === qrUrl);
  }

  async function savePdf(data, phone, qrUrl, setStage) {
    check(data && data.hist.length === 480 && Number.isInteger(data.pm) && data.pm >= 1 && data.pm <= 180);
    check(data.hist.every(h => Number.isFinite(h.value) && h.value > 0));
    const firstHit = data.hist.findIndex(h => h.value >= data.target);
    check(data.g === (firstHit === -1 ? null : firstHit + 1));
    setStage("load");
    if (!template) template = loadTemplate().catch(error => { template = null; throw error; });
    const loaded = await template;
    setStage("build");
    const assets = { ...loaded, qr: planQr(qrUrl, phone) };
    const blob = buildPlanPdf(data, phone, assets, pdfContract);
    setStage("check");
    await verifyPdf(blob, qrUrl);
    setStage("save");
    const name = "plan-pds-gazfond.pdf";
    if (phone && navigator.canShare && navigator.share && typeof File === "function") {
      const files = [new File([blob], name, {type: blob.type})];
      if (navigator.canShare({files})) {
        try { await navigator.share({files, title: "Мой план ПДС"}); return true; }
        catch (error) { if (error.name === "AbortError") return false; }
      }
    }
    download(blob, name);
    return true;
  }

  function initPdf(state, makePlan, say, failed, completed, progress = () => {}) {
    // bind допускает только одну активную выгрузку.
    let stage;
    function setStage(value) { stage = value; }
    const mobile = matchMedia("(max-width: 48rem), (pointer: coarse) and (max-width: 64rem)");
    bind("[data-pdf]", async button => {
      stage = "unknown";
      const phone = mobile.matches;
      progress("plan_pdf_start", button, phone);
      stage = "check";
      validate(state);
      const label = button.querySelector(".pdf-t");
      const original = label.textContent;
      label.textContent = "Готовим план…";
      button.style.setProperty("--pp", 0.25);
      try {
        stage = "build";
        const plan = makePlan();
        stage = "check";
        validate(state);
        check(plan.monthly === state.monthly && plan.target === state.target && plan.first === state.first);
        check(plan.startMonth === state.startMonth && plan.sex === state.sex && plan.age === state.age && plan.k === state.k);
        const qrUrl = PdsPlanLinks.create(state, plan.startYear, phone);
        if (!await savePdf(plan, phone, qrUrl, setStage)) {
          progress("plan_pdf_cancel", button, phone);
          return;
        }
        completed(button, phone);
        button.style.setProperty("--pp", 1);
        button.classList.add("done");
        label.textContent = "План готов";
        if (!phone) say("План сохранён в PDF", button);
        await new Promise(resolve => setTimeout(resolve, 1800));
      } finally {
        button.classList.remove("done");
        button.style.setProperty("--pp", 0);
        label.textContent = original;
      }
    }, button => failed(button, stage));
  }

  function initCalendar(create, failed) {
    bind("[data-remind]", button => create(button, saveCalendar), failed);
  }

  return Object.freeze({ page, campaign, validate, initCalendar, initPdf });
})();
