(function (O) {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  let closeSheet = () => {};

  function init(onAction) {
    const nav = $("#bottom-nav");
    const sheet = $("#more-sheet");
    if (!nav || !sheet) return;
    const more = $('[data-action="more"]', nav);
    if (!more) return;

    closeSheet = () => {
      if (sheet.open) sheet.close();
      more.setAttribute("aria-expanded", "false");
    };

    more.addEventListener("click", () => {
      if (sheet.open) {
        closeSheet();
        return;
      }
      sheet.showModal();
      more.setAttribute("aria-expanded", "true");
    });

    sheet.addEventListener("close", () => {
      more.setAttribute("aria-expanded", "false");
    });
    sheet.addEventListener("click", (event) => {
      if (event.target === sheet) closeSheet();
    });
    $$(".sheet-item", sheet).forEach((item) => {
      item.addEventListener("click", () => {
        const action = item.dataset.action;
        closeSheet();
        if (action && onAction) onAction(action);
      });
    });
  }

  function setRoute(route) {
    const nav = $("#bottom-nav");
    if (!nav) return;
    closeSheet();
    nav.hidden = Boolean(route.hideNav);
    $$("[data-tab]", nav).forEach((tab) => {
      if (tab.dataset.tab === route.tab) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
  }

  O.MobileNav = { init, setRoute };
})(globalThis.Outgoings = globalThis.Outgoings || {});
