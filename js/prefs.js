(function (O) {
  "use strict";

  const KEY = "outgoings.prefs.v1";
  const DEFAULTS = {
    income1: 0,
    income2: 0,
    otherIncome: 0,
    twoIncomes: false,
    guidedBudget: true,
    fixedBudget: 0,
    payDate: 1,
    welcomeSeen: false,
  };
  const NUMBER_KEYS = ["income1", "income2", "otherIncome", "fixedBudget"];
  const BOOLEAN_KEYS = ["twoIncomes", "guidedBudget", "welcomeSeen"];

  function num(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    if (typeof value !== "string") return 0;
    const text = value.trim();
    if (!text) return 0;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function filterPayDate(prev, next) {
    return /^(?:[1-9]|[12][0-9]|3[01])$/.test(String(next)) ? next : prev;
  }

  function applyPatch(target, patch) {
    if (!patch || typeof patch !== "object") return target;
    const has = (key) => Object.prototype.hasOwnProperty.call(patch, key);
    for (const key of NUMBER_KEYS) {
      if (has(key)) target[key] = Math.max(0, num(patch[key]));
    }
    if (has("payDate")) {
      const day = patch.payDate;
      if (Number.isInteger(day) && day >= 1 && day <= 31) target.payDate = day;
    }
    for (const key of BOOLEAN_KEYS) {
      if (has(key)) target[key] = Boolean(patch[key]);
    }
    return target;
  }

  function create(backend) {
    function load() {
      const prefs = { ...DEFAULTS };
      const raw = backend.getItem(KEY);
      if (raw == null) return prefs;
      try {
        const stored = JSON.parse(raw);
        if (stored && typeof stored === "object" && !Array.isArray(stored)) applyPatch(prefs, stored);
        else return { ...DEFAULTS };
      } catch (error) {
        return { ...DEFAULTS };
      }
      return prefs;
    }

    function all() {
      return load();
    }

    function get(key) {
      return load()[key];
    }

    function save(patch) {
      const next = applyPatch(load(), patch);
      backend.setItem(KEY, JSON.stringify(next));
      return next;
    }

    return { all, get, save };
  }

  O.Prefs = { DEFAULTS, num, filterPayDate, create };

  if (typeof module !== "undefined") module.exports = O.Prefs;
})(globalThis.Outgoings = globalThis.Outgoings || {});
