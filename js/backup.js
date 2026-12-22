(function (O) {
  "use strict";

  const D = O.Date || (typeof require === "function" ? require("./date.js") : null);
  const KEY_ORDER = ["id", "payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes"];
  const LEGACY_KEYS = ["ID", "Due_on", "Notes", "Price", "Amount_left", "Expires", "Payee", "Archived", "Frequency"];
  const LEGACY_MAP = [["ID", "id"], ["Payee", "payee"], ["Price", "price"], ["Frequency", "frequencyMonths"],
    ["Amount_left", "amountLeft"], ["Expires", "expires"], ["Notes", "notes"]];
  const has = (item, key) => Object.prototype.hasOwnProperty.call(item, key);
  const hasAny = (item, keys) => keys.some((key) => has(item, key));

  function exportJSON(records) {
    const list = (records || []).map((record) => {
      const item = {};
      for (const key of KEY_ORDER) item[key] = record[key];
      return item;
    });
    return JSON.stringify(list, null, 2);
  }

  function validISO(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
  }

  function fail(error) {
    return { ok: false, error };
  }

  function epochToISO(value) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return null;
    const date = new Date(value * 1000);
    return Number.isNaN(date.getTime()) ? null : D.toISO(date);
  }

  function legacyToWeb(item, index) {
    const web = {};
    for (const [legacyKey, webKey] of LEGACY_MAP) {
      if (has(item, legacyKey)) web[webKey] = item[legacyKey];
    }
    if (has(item, "Due_on")) {
      const dueOn = epochToISO(item.Due_on);
      if (!dueOn) return fail(`Item ${index + 1}: Due_on must be a valid epoch timestamp`);
      web.dueOn = dueOn;
    }
    return { ok: true, item: web };
  }

  function convertLegacy(parsed) {
    const list = [];
    for (let index = 0; index < parsed.length; index += 1) {
      const item = parsed[index];
      if (item.Archived === 1 || item.Archived === "1" || item.Archived === true) continue;
      const result = legacyToWeb(item, index);
      if (!result.ok) return result;
      list.push(result.item);
    }
    return { ok: true, list };
  }

  function detectFormat(parsed) {
    let legacy = 0;
    let web = 0;
    for (const item of parsed) {
      const isLegacy = hasAny(item, LEGACY_KEYS);
      const isWeb = hasAny(item, KEY_ORDER);
      if (isLegacy && isWeb) return fail("Mixed backup formats");
      if (isLegacy) legacy += 1;
      else if (isWeb) web += 1;
    }
    return legacy > 0 && web > 0 ? fail("Mixed backup formats") : { ok: true, legacy: legacy > 0 };
  }

  function parseImport(text, todayISO) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return fail("Invalid JSON");
    }
    if (!Array.isArray(parsed)) return fail("Backup must be a JSON array");
    for (let index = 0; index < parsed.length; index += 1) {
      const item = parsed[index];
      if (!item || typeof item !== "object" || Array.isArray(item)) return fail(`Item ${index + 1} is not an object`);
    }
    const detected = detectFormat(parsed);
    if (!detected.ok) return detected;
    let items = parsed;
    if (detected.legacy) {
      const converted = convertLegacy(parsed);
      if (!converted.ok) return converted;
      items = converted.list;
    }

    const maxId = items.reduce((max, item) => {
      return Number.isInteger(item.id) && item.id > 0 && item.id > max ? item.id : max;
    }, 0);
    let nextId = maxId;
    const seenIds = new Set();
    const list = [];

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (item.payee !== undefined && typeof item.payee !== "string") {
        return fail(`Item ${index + 1}: payee must be a string`);
      }
      if (typeof item.price !== "number" || !Number.isFinite(item.price) || item.price < 0) {
        return fail(`Item ${index + 1}: price must be a non-negative number`);
      }
      const hasDueOn = has(item, "dueOn");
      if (hasDueOn && !validISO(item.dueOn)) {
        return fail(`Item ${index + 1}: dueOn must be a valid date`);
      }

      const hasId = Number.isInteger(item.id) && item.id > 0 && !seenIds.has(item.id);
      const id = hasId ? item.id : nextId + 1;
      if (!hasId) nextId = id;
      seenIds.add(id);

      list.push({
        id,
        payee: item.payee === undefined ? "" : item.payee,
        price: item.price,
        dueOn: hasDueOn ? item.dueOn : todayISO,
        frequencyMonths: Number.isInteger(item.frequencyMonths) && item.frequencyMonths >= 1
          ? item.frequencyMonths
          : 1,
        amountLeft: typeof item.amountLeft === "number" && Number.isFinite(item.amountLeft) && item.amountLeft > 0
          ? item.amountLeft
          : 0,
        expires: typeof item.expires === "string" ? item.expires : "",
        notes: typeof item.notes === "string" ? item.notes : "",
      });
    }

    return { ok: true, list };
  }

  function applyImport(text, store, todayISO) {
    const result = parseImport(text, todayISO);
    if (result.ok) store.replaceAll(result.list);
    return result;
  }

  O.Backup = { exportJSON, parseImport, applyImport };

  if (typeof module !== "undefined") module.exports = O.Backup;
})(globalThis.Outgoings = globalThis.Outgoings || {});
