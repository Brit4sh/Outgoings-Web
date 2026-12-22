(function (O) {
  "use strict";

  function createBackup(store) {
    try {
      const blob = new Blob([O.Backup.exportJSON(store.all())], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "outgoings-backup.json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      O.UI.toast("Backup created successfully");
    } catch (error) {
      O.UI.toast("Failed to create backup");
    }
  }

  function wireImport(input, store, onImported) {
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      file.text().then((text) => {
        let ok = false;
        try {
          ok = O.Backup.applyImport(text, store, O.Date.todayISO()).ok;
        } catch (error) {
          ok = false;
        }
        if (ok && onImported) onImported();
        O.UI.toast(ok ? "Backup imported successfully" : "Failed to import backup");
        input.value = "";
      }).catch(() => {
        O.UI.toast("Failed to import backup");
        input.value = "";
      });
    });
  }

  O.BackupActions = { createBackup, wireImport };
})(globalThis.Outgoings = globalThis.Outgoings || {});
