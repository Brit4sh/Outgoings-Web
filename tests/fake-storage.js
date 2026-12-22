function createBackend() {
  const items = new Map();
  return {
    getItem(key) {
      return items.has(key) ? items.get(key) : null;
    },
    setItem(key, value) {
      items.set(String(key), String(value));
    },
    removeItem(key) {
      items.delete(key);
    },
    clear() {
      items.clear();
    },
  };
}

function iso(y, m, d) {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function makeDebit(overrides = {}) {
  return {
    id: 1,
    payee: "Test",
    price: 10,
    dueOn: "2026-01-15",
    frequencyMonths: 1,
    amountLeft: 0,
    expires: "",
    notes: "",
    ...overrides,
  };
}

module.exports = { createBackend, iso, makeDebit };
