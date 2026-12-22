(function (O) {
  "use strict";

  function render(ctx) {
    const today = O.Date.todayISO();
    const records = O.Model.sort(ctx.store.all(), today);
    const body = records.length
      ? `<div class="debit-list">${records.map((record) => card(record, today)).join("")}</div>`
      : `<div class="empty-state">
          <p class="empty-title">No debits yet</p>
          <p>Use the ＋ button to add your first debit.</p>
        </div>`;
    ctx.root.innerHTML = `<section class="screen">
      <h2 class="screen-title">Debits</h2>
      ${body}
      <a class="fab" href="#/add" aria-label="Add debit">＋</a>
    </section>`;
  }

  function card(record, today) {
    const next = O.Date.nextDue(record.dueOn, record.frequencyMonths, today);
    const day = O.Date.ordinal(Number(next.slice(8, 10)));
    const freq = record.frequencyMonths > 1
      ? `<span class="debit-freq">Every ${O.UI.escapeHTML(record.frequencyMonths)} months</span>`
      : "";
    return `<a class="debit-card" href="#/edit/${encodeURIComponent(record.id)}">
      <span class="debit-payee">${O.UI.escapeHTML(record.payee)}</span>
      <span class="debit-price">${O.UI.formatGBPPlain(Number(record.price))}</span>
      <span class="debit-due">${day}</span>
      ${freq}
    </a>`;
  }

  O.ViewList = { render };
})(globalThis.Outgoings = globalThis.Outgoings || {});
