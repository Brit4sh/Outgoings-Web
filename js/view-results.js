(function (O) {
  "use strict";

  function render(ctx) {
    const result = O.Calc.compute({
      debits: ctx.store.all(),
      prefs: ctx.prefs.all(),
      todayISO: O.Date.todayISO(),
    });
    const model = O.Chart.model(result);
    ctx.root.innerHTML = `<section class="screen">
      <h2 class="screen-title">Results</h2>
      ${O.Chart.svg(model)}
    </section>`;
  }

  O.ViewResults = { render };
})(globalThis.Outgoings = globalThis.Outgoings || {});
