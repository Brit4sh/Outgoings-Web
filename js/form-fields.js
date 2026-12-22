(function (O) {
  "use strict";

  const NAMES = ["payee", "price", "dueOn", "frequencyMonths", "amountLeft", "expires", "notes"];

  function value(values, name) {
    const raw = values[name];
    return O.UI.escapeHTML(raw == null ? "" : raw);
  }

  function html(values = {}, options = {}) {
    const deleteButton = options.deleteButton
      ? `<button type="button" class="btn btn-danger" data-action="delete">Delete</button>`
      : "";
    return `<form id="debit-form" class="form" novalidate>
      <div class="field">
        <label for="f-payee">Payee</label>
        <input id="f-payee" name="payee" type="text" autocomplete="off" value="${value(values, "payee")}" aria-describedby="err-payee">
        <p class="field-error" id="err-payee" hidden></p>
      </div>
      <div class="field">
        <label for="f-price">Price</label>
        <input id="f-price" name="price" type="number" step="0.01" min="0" inputmode="decimal" value="${value(values, "price")}" aria-describedby="err-price">
        <p class="field-error" id="err-price" hidden></p>
      </div>
      <div class="field">
        <label for="f-dueOn">Due date</label>
        <input id="f-dueOn" name="dueOn" type="date" value="${value(values, "dueOn")}">
      </div>
      <div class="field">
        <label for="f-frequencyMonths">Frequency in months</label>
        <input id="f-frequencyMonths" name="frequencyMonths" type="number" step="1" min="1" placeholder="1" value="${value(values, "frequencyMonths")}" aria-describedby="err-frequencyMonths">
        <p class="field-error" id="err-frequencyMonths" hidden></p>
      </div>
      <div class="field">
        <label for="f-amountLeft">Remaining</label>
        <input id="f-amountLeft" name="amountLeft" type="number" step="0.01" min="0" inputmode="decimal" value="${value(values, "amountLeft")}">
      </div>
      <div class="field">
        <label for="f-expires">Expires</label>
        <input id="f-expires" name="expires" type="text" value="${value(values, "expires")}">
      </div>
      <div class="field">
        <label for="f-notes">Notes</label>
        <input id="f-notes" name="notes" type="text" value="${value(values, "notes")}">
      </div>
      <div class="form-actions">
        ${deleteButton}
        <button type="button" class="btn" data-action="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save</button>
      </div>
    </form>`;
  }

  function readForm(form) {
    const values = {};
    for (const name of NAMES) values[name] = form.elements[name].value;
    return values;
  }

  function formatForEdit(record) {
    return {
      ...record,
      price: Number(record.price).toFixed(2),
      amountLeft: Number(record.amountLeft).toFixed(2),
    };
  }

  function showErrors(form, errors) {
    for (const name of NAMES) {
      const errorEl = form.querySelector(`#err-${name}`);
      if (!errorEl) continue;
      const found = errors.find((error) => error.field === name);
      errorEl.textContent = found ? found.message : "";
      errorEl.hidden = !found;
      const input = form.elements[name];
      if (found) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  O.FormFields = { html, readForm, formatForEdit, showErrors };
})(globalThis.Outgoings = globalThis.Outgoings || {});
