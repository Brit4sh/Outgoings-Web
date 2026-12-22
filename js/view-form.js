(function (O) {
  "use strict";

  function add(ctx) {
    ctx.root.innerHTML = `<section class="screen">
      <h2 class="screen-title">Add Debit</h2>
      ${O.FormFields.html({ dueOn: O.Date.todayISO() })}
    </section>`;
    wire(ctx, null);
  }

  function edit(ctx) {
    const id = Number(ctx.params[0]);
    const record = ctx.store.get(id);
    if (!record) {
      location.replace("#/");
      return;
    }
    ctx.root.innerHTML = `<section class="screen">
      <h2 class="screen-title">Edit Debit</h2>
      ${O.FormFields.html(O.FormFields.formatForEdit(record), { deleteButton: true })}
    </section>`;
    wire(ctx, record);
  }

  function wire(ctx, record) {
    const form = ctx.root.querySelector("#debit-form");

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = O.FormFields.readForm(form);
      const result = O.Model.validate(values, O.Date.todayISO());
      if (!result.ok) {
        O.FormFields.showErrors(form, result.errors);
        const first = result.errors[0];
        const field = form.elements[first.field];
        if (field) field.focus();
        O.UI.toast(first.message);
        return;
      }
      O.FormFields.showErrors(form, []);
      if (!record) {
        let saved = null;
        try {
          saved = ctx.store.insert(result.record);
        } catch (error) {
          saved = null;
        }
        if (saved) {
          O.UI.toast("Data added");
          ctx.navigate("#/");
        } else {
          O.UI.toast("Data not added");
        }
        return;
      }
      let updated = false;
      try {
        updated = ctx.store.update(record.id, result.record);
      } catch (error) {
        updated = false;
      }
      if (updated) {
        O.UI.toast("Data Updated");
        ctx.navigate("#/");
      } else {
        O.UI.toast("Data not Updated");
      }
    });

    form.querySelector('[data-action="cancel"]').addEventListener("click", () => {
      ctx.navigate("#/");
    });

    const deleteButton = form.querySelector('[data-action="delete"]');
    if (!deleteButton) return;
    deleteButton.addEventListener("click", () => {
      O.UI.confirm({
        title: "Remove Debit",
        message: "Are you sure you want to permanently remove this debit?",
        confirmLabel: "Delete",
        cancelLabel: "Cancel",
      }).then((confirmed) => {
        if (!confirmed) return;
        let removed = false;
        try {
          removed = ctx.store.remove(record.id);
        } catch (error) {
          removed = false;
        }
        if (removed) {
          O.UI.toast("Debit removed");
          ctx.navigate("#/");
        } else {
          O.UI.toast("Debit failed to remove");
        }
      });
    });
  }

  O.ViewForm = { add, edit };
})(globalThis.Outgoings = globalThis.Outgoings || {});
