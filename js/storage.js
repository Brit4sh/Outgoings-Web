(function (O) {
  "use strict";

  const D = O.Date || (typeof require === "function" ? require("./date.js") : null);
  const M = O.Model || (typeof require === "function" ? require("./model.js") : null);
  const KEY = "outgoings.debits.v1";

  function validISO(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
  }

  function validRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record)) return false;
    if (!Number.isInteger(record.id) || record.id < 1) return false;
    if (typeof record.payee !== "string") return false;
    if (typeof record.price !== "number" || !Number.isFinite(record.price) || record.price < 0) return false;
    if (!validISO(record.dueOn)) return false;
    if (!Number.isInteger(record.frequencyMonths) || record.frequencyMonths < 1) return false;
    if (typeof record.amountLeft !== "number" || !Number.isFinite(record.amountLeft) || record.amountLeft < 0) return false;
    return typeof record.expires === "string" && typeof record.notes === "string";
  }

  function validList(list) {
    if (!Array.isArray(list)) return false;
    const ids = new Set();
    for (const record of list) {
      if (!validRecord(record) || ids.has(record.id)) return false;
      ids.add(record.id);
    }
    return true;
  }

  function create(backend, todayISO = D.todayISO(), onError) {
    let reported = false;

    function reportError() {
      if (reported) return;
      reported = true;
      if (typeof onError === "function") onError();
    }

    function save(list) {
      backend.setItem(KEY, JSON.stringify(list));
    }

    function makeSeed() {
      const list = [{
        id: 1,
        payee: "🏠 Rent",
        price: 100,
        dueOn: todayISO,
        frequencyMonths: 1,
        amountLeft: 600,
        expires: "30th",
        notes: "Add some notes",
      }];
      save(list);
      return list;
    }

    function read() {
      const raw = backend.getItem(KEY);
      if (raw == null) return makeSeed();
      try {
        const parsed = JSON.parse(raw);
        if (validList(parsed)) return parsed;
      } catch (error) {
        // Fall through to the seed for corrupt JSON.
      }
      reportError();
      return makeSeed();
    }

    function shape(draft, id) {
      const record = { id };
      for (const field of M.FIELDS) record[field] = draft[field];
      return record;
    }

    function all() {
      return read();
    }

    function get(id) {
      return read().find((record) => record.id === id) || null;
    }

    function insert(draft) {
      const list = read();
      const record = shape(draft, M.nextId(list));
      list.push(record);
      save(list);
      return record;
    }

    function update(id, draft) {
      const list = read();
      const index = list.findIndex((record) => record.id === id);
      if (index === -1) return false;
      list[index] = shape(draft, id);
      save(list);
      return true;
    }

    function remove(id) {
      const list = read();
      const next = list.filter((record) => record.id !== id);
      if (next.length === list.length) return false;
      save(next);
      return true;
    }

    function replaceAll(records) {
      save(records);
    }

    return { all, get, insert, update, remove, replaceAll };
  }

  O.Storage = { KEY, create };

  if (typeof module !== "undefined") module.exports = O.Storage;
})(globalThis.Outgoings = globalThis.Outgoings || {});
