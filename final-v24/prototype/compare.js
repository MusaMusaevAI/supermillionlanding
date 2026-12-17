// Use the original controls so recalculation, the graph and exports share one state.
(() => {
  "use strict";
  const find = (selector) => document.querySelector(selector);
  const comparison = find("#comparison > details");
  function openComparison() {
    if (location.hash === "#comparison") comparison.open = true;
  }
  openComparison();
  window.addEventListener("hashchange", openComparison);
  const result = find("#pResult");
  const mode = find('#modeSeg [data-mode="monthly"]');
  const goal = find('#goalSeg [data-v="1000000"]');
  const go = find("#calcGo");
  const back = find("#calcBack");
  if (!result || !mode || !goal || !go || !back || typeof CALC === "undefined") return;
  result.tabIndex = -1;
  result.setAttribute("role", "region");
  result.setAttribute("aria-labelledby", "resLabel termNum termUnit termSub");

  for (const action of document.querySelectorAll(".compare-action")) {
    const button = action.querySelector("button");
    const preset = Array.from(document.querySelectorAll("#presetSeg button"))
      .find((el) => el.dataset.v === button.dataset.monthly);
    if (!preset) continue;
    button.addEventListener("click", () => {
      mode.click();
      goal.click();
      preset.click();
      requestAnimationFrame(() => {
        const focusResult = () => result.focus({preventScroll: true});
        if (go.getClientRects().length) {
          // The mobile calculator sets focus on Back when it shows the result.
          back.addEventListener("focus", focusResult, {once: true});
          go.click();
        } else {
          find("#calcClip").scrollIntoView({block: "start"});
          focusResult();
        }
      });
    });
    action.hidden = false;
  }
})();
