(function (O) {
  "use strict";

  const Ch = O.Chart || (typeof require === "function" ? require("./chart.js") : null);

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHTML(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(message) {
    const region = $("#toast-region");
    if (!region) return;
    const item = document.createElement("div");
    item.className = "toast";
    item.textContent = message;
    region.append(item);
    setTimeout(() => item.remove(), 2500);
  }

  function wireDialog(dialog) {
    if (dialog.dataset.wired) return;
    dialog.dataset.wired = "true";
    dialog.addEventListener("click", (event) => {
      const button = event.target.closest("button[value]");
      if (!button) return;
      event.preventDefault();
      dialog.close(button.value);
    });
  }

  function confirm({ title, message, confirmLabel = "OK", cancelLabel = "Cancel" }) {
    const dialog = $("#confirm-dialog");
    wireDialog(dialog);
    $(".dialog-title", dialog).textContent = title;
    $(".dialog-message", dialog).textContent = message;
    $('button[value="cancel"]', dialog).textContent = cancelLabel;
    $('button[value="confirm"]', dialog).textContent = confirmLabel;
    return new Promise((resolve) => {
      const onClose = () => {
        dialog.removeEventListener("close", onClose);
        resolve(dialog.returnValue === "confirm");
      };
      dialog.addEventListener("close", onClose);
      dialog.returnValue = "";
      dialog.showModal();
    });
  }

  function info({ title, message }) {
    const dialog = $("#info-dialog");
    wireDialog(dialog);
    $(".dialog-title", dialog).textContent = title;
    $(".dialog-message", dialog).textContent = message;
    return new Promise((resolve) => {
      const onClose = () => {
        dialog.removeEventListener("close", onClose);
        resolve();
      };
      dialog.addEventListener("close", onClose);
      dialog.returnValue = "";
      dialog.showModal();
    });
  }

  O.UI = {
    $,
    $$,
    escapeHTML,
    toast,
    confirm,
    info,
    formatGBP: Ch.formatGBP,
    formatGBPPlain: Ch.formatGBPPlain,
  };

  if (typeof module !== "undefined") module.exports = O.UI;
})(globalThis.Outgoings = globalThis.Outgoings || {});
