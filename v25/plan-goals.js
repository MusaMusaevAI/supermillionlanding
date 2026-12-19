// Наблюдаем только за основным калькулятором. Значения полей остаются внутри замыкания.
const PdsPlanGoals = (function () {
  "use strict";

  function mount(state, track) {
    const byId = id => document.getElementById(id);
    const stacked = matchMedia("(max-width: 1139.98px)");
    const layout = () => stacked.matches ? "stacked" : "wide";
    const params = byId("pParams");
    const chart = byId("chart");
    const seen = new Set();

    function once(id, details, key = id) {
      if (seen.has(key)) return;
      seen.add(key);
      track(id, details);
    }

    // Для каждого показа нужна непрерывная секунда. При возврате во вкладку
    // начинаем заново, даже если на экране осталась та же часть элемента.
    function observe(elements, report) {
      if (!window.IntersectionObserver) return () => {};
      const visible = new Set();
      let timer;
      function stop() {
        clearTimeout(timer);
        timer = null;
      }
      function update() {
        if (document.hidden || visible.size !== elements.length) return stop();
        if (timer != null) return;
        timer = setTimeout(() => {
          timer = null;
          if (!document.hidden && elements.every(el => getComputedStyle(el).visibility === "visible") && report()) {
            observer.disconnect();
            document.removeEventListener("visibilitychange", update);
          }
        }, 1000);
      }
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && entry.intersectionRect.width > 0) {
            visible.add(entry.target);
          } else {
            visible.delete(entry.target);
            stop();
          }
        }
        update();
      }, { threshold: 0.5 });
      elements.forEach(el => observer.observe(el));
      document.addEventListener("visibilitychange", update);
      return function restart() { stop(); update(); };
    }

    observe([byId("modeSeg")], () => {
      track("calc_view", { layout: layout() });
      return true;
    });
    document.querySelectorAll('a[data-goal="cta_contract"]').forEach(button => {
      const pos = button.dataset.pos;
      observe([button], () => {
        once("cta_view", { pos }, "cta_view:" + pos);
        return true;
      });
    });

    // В режиме срока сумма вычисляется автоматически и не является новым вводом.
    function snapshot() {
      return [state.mode, state.mode === "term" ? state.years : state.monthly,
        state.target, state.first, state.age, state.sex, state.k, state.reinvest].join("/");
    }
    let pending = null, shown = null, edit = null;
    const restart = observe([byId("termNum"), byId("payNum")], () => {
      if (!edit && pending && pending !== shown && pending === snapshot()) {
        track(shown === null ? "calc_personal_result" : "calc_recalculate",
          { mode: state.mode, layout: layout() });
        shown = pending;
        pending = null;
      }
      return false;
    });
    function commit(before) {
      const after = snapshot();
      if (after === before) return;
      once("calc_params_changed");
      pending = after;
      // Обработчик калькулятора уже поставил перерисовку в очередь.
      requestAnimationFrame(restart);
    }

    // Снимок перед обработчиком кнопки и сравнение после него исключают
    // повторы активного варианта, автозаполнение из PDF и изменения в примере.
    const clicks = new WeakMap();
    params.addEventListener("click", event => {
      const button = event.target.closest(".gf-segmented button");
      if (event.isTrusted && button) {
        clicks.set(event, { button, before: snapshot(), wasHidden: byId("goalCustom").hidden });
      }
    }, true);
    params.addEventListener("click", event => {
      if (!clicks.has(event)) return;
      const { button, before, wasHidden } = clicks.get(event);
      if (button.dataset.v === "custom") {
        if (wasHidden && !byId("goalCustom").hidden) track("calc_custom_open");
        return;
      }
      if (before === snapshot()) return;
      const group = button.parentElement.id;
      if (group === "modeSeg") track("calc_mode_change", { mode: state.mode });
      if (group === "presetSeg") track("calc_amount_change", { method: "preset" });
      commit(before);
    });

    // Один input может приходить на каждый пиксель. change фиксирует
    // завершение жеста, нажатие клавиши или подтверждение текстового ввода.
    params.addEventListener("input", event => {
      if (!event.isTrusted || !event.target.matches("input")) return;
      if (!edit || edit.field !== event.target) edit = { field: event.target, before: snapshot() };
      edit.value = event.target.value;
    }, true);
    params.addEventListener("change", event => {
      if (!event.isTrusted || !edit || event.target !== edit.field) return;
      const { field, before, value } = edit;
      edit = null;
      if (field.id === "goalNum" || field.id === "monthlyNum") {
        const digits = value.replace(/[\s₽]/g, "");
        const number = Number(digits);
        const valid = /^\d+$/.test(digits) && (field.id === "goalNum"
          ? number >= 100000 && number <= 50000000
          : number >= 500 && number <= 500000);
        if (!valid) return;
      }
      if (before === snapshot()) { restart(); return; }
      if (field.id === "goalNum") track("calc_custom_set");
      if (field.id === "monthlyNum") track("calc_amount_change", { method: "own" });
      if (field.id === "monthly") track("calc_amount_change", { method: "slider" });
      if (field.id === "years") track("calc_term_change");
      commit(before);
    });
    params.addEventListener("focusout", event => {
      // При возврате к исходной строке браузер может не прислать change.
      if (edit && edit.field === event.target) { edit = null; restart(); }
    });
    byId("calcBack").addEventListener("click", event => {
      if (event.isTrusted && stacked.matches) track("calc_edit_return");
    });

    let hover;
    function clearHover() { clearTimeout(hover); hover = null; }
    function inspect() {
      clearHover();
      if (!document.hidden && !byId("tip").hidden) once("chart_interact");
    }
    chart.addEventListener("click", event => { if (event.isTrusted) inspect(); });
    chart.addEventListener("pointermove", event => {
      if (event.isTrusted && event.pointerType === "mouse" && !hover && !seen.has("chart_interact")) {
        hover = setTimeout(inspect, 1000);
      }
    });
    chart.addEventListener("pointerleave", clearHover);
    chart.addEventListener("pointercancel", clearHover);
    window.addEventListener("scroll", clearHover, { passive: true });
    document.addEventListener("visibilitychange", clearHover);

    return function linkOpened(medium) {
      if (!medium) { track("plan_link_invalid"); return; }
      pending = edit = null;
      track("plan_restore", { medium });
    };
  }

  return Object.freeze({ mount });
})();
