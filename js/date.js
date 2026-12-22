(function (O) {
  "use strict";

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pad(n, width = 2) {
    return String(n).padStart(width, "0");
  }

  function toISO(date) {
    return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function todayISO() {
    return toISO(new Date());
  }

  function fromISO(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function addMonths(iso, n) {
    const [y, m, d] = String(iso).split("-").map(Number);
    const target = new Date(y, m - 1 + n, 1);
    const year = target.getFullYear();
    const month = target.getMonth() + 1;
    const lastDay = new Date(year, month, 0).getDate();
    return toISO(new Date(year, month - 1, Math.min(d, lastDay)));
  }

  function nextDue(dueOnISO, frequencyMonths, todayISOArg) {
    const step = Number.isInteger(frequencyMonths) && frequencyMonths >= 1 ? frequencyMonths : 1;
    let due = dueOnISO;
    while (due < todayISOArg) due = addMonths(due, step);
    return due;
  }

  function clampDate(y, m, d) {
    const last = new Date(y, m, 0).getDate();
    return toISO(new Date(y, m - 1, Math.min(Math.max(1, d), last)));
  }

  function nextPayday(todayISOArg, payDay) {
    const [y, m] = String(todayISOArg).split("-").map(Number);
    const day = Math.max(1, Math.trunc(Number(payDay)) || 1);
    const thisPay = clampDate(y, m, day);
    if (thisPay >= todayISOArg) return thisPay;
    return m === 12 ? clampDate(y + 1, 1, day) : clampDate(y, m + 1, day);
  }

  function ordinal(day) {
    const n = Math.abs(Math.trunc(Number(day)));
    const teen = n % 100;
    if (teen >= 11 && teen <= 13) return `${n}th`;
    switch (n % 10) {
      case 1: return `${n}st`;
      case 2: return `${n}nd`;
      case 3: return `${n}rd`;
      default: return `${n}th`;
    }
  }

  function formatShort(iso) {
    const [, m, d] = String(iso).split("-").map(Number);
    return `${d} ${MONTHS[m - 1]}`;
  }

  O.Date = {
    todayISO,
    toISO,
    fromISO,
    addMonths,
    nextDue,
    nextPayday,
    ordinal,
    formatShort,
  };

  if (typeof module !== "undefined") module.exports = O.Date;
})(globalThis.Outgoings = globalThis.Outgoings || {});
