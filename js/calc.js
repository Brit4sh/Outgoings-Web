(function (O) {
  "use strict";

  const D = O.Date || (typeof require === "function" ? require("./date.js") : null);
  const P = O.Prefs || (typeof require === "function" ? require("./prefs.js") : null);

  function withDefaults(prefs) {
    const merged = { ...P.DEFAULTS };
    for (const key of Object.keys(P.DEFAULTS)) {
      if (prefs && prefs[key] !== undefined) merged[key] = prefs[key];
    }
    return merged;
  }

  function compute({ debits, prefs, todayISO = D.todayISO() } = {}) {
    const p = withDefaults(prefs);
    const payday = D.nextPayday(todayISO, p.payDate);

    let upcoming = 0;
    for (const debit of debits || []) {
      const due = D.nextDue(debit.dueOn, debit.frequencyMonths, todayISO);
      if (due <= payday) upcoming += Number(debit.price) || 0;
    }

    const income = P.num(p.income1) + P.num(p.otherIncome) + (p.twoIncomes ? P.num(p.income2) : 0);
    const remaining = income - upcoming;
    const budget = p.guidedBudget
      ? Math.max(0, remaining * 0.6)
      : Math.max(0, P.num(p.fixedBudget));
    const leftOver = remaining - budget;

    return {
      today: todayISO,
      payday,
      income,
      upcoming,
      remaining,
      budget,
      leftOver,
    };
  }

  O.Calc = { compute };

  if (typeof module !== "undefined") module.exports = O.Calc;
})(globalThis.Outgoings = globalThis.Outgoings || {});
