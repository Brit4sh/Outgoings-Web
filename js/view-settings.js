(function (O) {
  "use strict";

  function render(ctx) {
    const data = ctx.prefs.all();
    ctx.root.innerHTML = `<section class="screen">
      <h2 class="screen-title">Settings</h2>
      <form id="settings-form" class="form" novalidate>
        ${moneyField("income1", "First income", data.income1)}
        ${moneyField("income2", "Second income", data.income2)}
        ${moneyField("otherIncome", "Other income", data.otherIncome)}
        <label class="toggle">
          <input id="s-twoIncomes" name="twoIncomes" type="checkbox" ${data.twoIncomes ? "checked" : ""}>
          Two incomes
        </label>
        <label class="toggle">
          <input id="s-guidedBudget" name="guidedBudget" type="checkbox" role="switch" ${data.guidedBudget ? "checked" : ""}>
          Guided budget
        </label>
        ${moneyField("fixedBudget", "Fixed budget", data.fixedBudget)}
        <div class="field">
          <label for="s-payDate">Pay date</label>
          <input id="s-payDate" name="payDate" type="text" inputmode="numeric" maxlength="2" autocomplete="off" value="${O.UI.escapeHTML(String(data.payDate))}">
        </div>
      </form>
    </section>`;
    wire(ctx, data);
  }

  function moneyField(name, label, value) {
    return `<div class="field">
        <label for="s-${name}">${label}</label>
        <input id="s-${name}" name="${name}" type="number" step="0.01" min="0" inputmode="decimal" value="${O.UI.escapeHTML(String(value))}">
      </div>`;
  }

  function wire(ctx, data) {
    const prefs = ctx.prefs;
    const form = ctx.root.querySelector("#settings-form");
    const income2 = form.elements.income2;
    const fixedBudget = form.elements.fixedBudget;
    const twoIncomes = form.elements.twoIncomes;
    const guidedBudget = form.elements.guidedBudget;
    const payDate = form.elements.payDate;

    function commit(patch, revert) {
      try {
        prefs.save(patch);
        return true;
      } catch (error) {
        O.UI.toast("Settings failed to save");
        revert();
        return false;
      }
    }

    function syncEnabled() {
      income2.disabled = !twoIncomes.checked;
      fixedBudget.disabled = guidedBudget.checked;
    }

    for (const name of ["income1", "income2", "otherIncome", "fixedBudget"]) {
      const input = form.elements[name];
      let saved = String(data[name]);
      input.addEventListener("change", () => {
        const value = O.Prefs.num(input.value);
        const next = Math.max(0, value);
        if (!commit({ [name]: next }, () => { input.value = saved; })) return;
        if (value < 0) input.value = "0";
        saved = String(next);
      });
    }

    let savedTwo = Boolean(data.twoIncomes);
    twoIncomes.addEventListener("change", () => {
      const next = twoIncomes.checked;
      if (commit({ twoIncomes: next }, () => { twoIncomes.checked = savedTwo; })) savedTwo = next;
      syncEnabled();
    });

    let savedGuided = Boolean(data.guidedBudget);
    guidedBudget.addEventListener("change", () => {
      const next = guidedBudget.checked;
      if (commit({ guidedBudget: next }, () => { guidedBudget.checked = savedGuided; })) {
        savedGuided = next;
      }
      syncEnabled();
    });

    let previous = String(data.payDate);
    function onPayDate() {
      const next = O.Prefs.filterPayDate(previous, payDate.value);
      if (next !== payDate.value) {
        payDate.value = previous;
        return;
      }
      const day = Number(next);
      if (commit({ payDate: day }, () => { payDate.value = previous; })) previous = next;
    }
    payDate.addEventListener("beforeinput", onPayDate);
    payDate.addEventListener("input", onPayDate);

    syncEnabled();
  }

  O.ViewSettings = { render };
})(globalThis.Outgoings = globalThis.Outgoings || {});
