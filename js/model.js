(function (O) {
  "use strict";

  const D = O.Date || (typeof require === "function" ? require("./date.js") : null);
  const FIELDS = ["payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes"];

  function trimmed(value) {
    return value == null ? "" : String(value).trim();
  }

  function validate(input, todayISO) {
    const values = input || {};
    const errors = [];

    const payee = trimmed(values.payee);
    if (!payee) errors.push({ field: "payee", message: "Payee is a required field" });

    const priceText = trimmed(values.price);
    let price = 0;
    if (!priceText) {
      errors.push({ field: "price", message: "Price is a required field" });
    } else {
      price = Number(priceText);
      if (!Number.isFinite(price) || price < 0) {
        price = 0;
        errors.push({ field: "price", message: "Price has to be greater than or equal to 0" });
      }
    }

    const frequencyText = trimmed(values.frequencyMonths);
    let frequencyMonths = 1;
    if (frequencyText) {
      const parsed = Number(frequencyText);
      if (Number.isInteger(parsed) && parsed >= 1) frequencyMonths = parsed;
      else errors.push({ field: "frequencyMonths", message: "Frequency has to be greater than 0" });
    }

    let amountLeft = 0;
    const amountText = trimmed(values.amountLeft);
    if (amountText) {
      const parsed = Number(amountText);
      if (Number.isFinite(parsed) && parsed > 0) amountLeft = parsed;
    }

    const dueText = trimmed(values.dueOn);
    const record = {
      payee,
      price,
      dueOn: dueText || todayISO,
      frequencyMonths,
      amountLeft,
      expires: trimmed(values.expires),
      notes: trimmed(values.notes),
    };

    return { ok: errors.length === 0, errors, record };
  }

  function sort(records, todayISO) {
    return [...records].sort((a, b) => {
      const dueA = D.nextDue(a.dueOn, a.frequencyMonths, todayISO);
      const dueB = D.nextDue(b.dueOn, b.frequencyMonths, todayISO);
      if (dueA < dueB) return -1;
      if (dueA > dueB) return 1;
      return a.id - b.id;
    });
  }

  function nextId(records) {
    const max = records.reduce((current, record) => {
      return Number.isInteger(record.id) && record.id > current ? record.id : current;
    }, 0);
    return max + 1;
  }

  O.Model = { FIELDS, validate, sort, nextId };

  if (typeof module !== "undefined") module.exports = O.Model;
})(globalThis.Outgoings = globalThis.Outgoings || {});
