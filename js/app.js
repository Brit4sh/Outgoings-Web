(function (O) {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const ROUTES = [
    { pattern: /^#\/$/, nav: null, tab: "debits", render: (ctx) => O.ViewList.render(ctx) },
    { pattern: /^#\/add$/, nav: null, tab: "debits", render: (ctx) => O.ViewForm.add(ctx) },
    { pattern: /^#\/edit\/(\d+)$/, nav: null, tab: "debits", render: (ctx) => O.ViewForm.edit(ctx) },
    { pattern: /^#\/results$/, nav: "results", tab: "results", render: (ctx) => O.ViewResults.render(ctx) },
    { pattern: /^#\/settings$/, nav: "settings", tab: "settings", render: (ctx) => O.ViewSettings.render(ctx) },
    { pattern: /^#\/welcome$/, nav: null, hideNav: true, render: (ctx) => O.ViewWelcome.render(ctx) },
    { pattern: /^#\/help$/, nav: "help", tab: "more", render: (ctx) => O.ViewInfo.render(ctx) },
  ];

  let started = false;

  const App = {
    store: null,
    prefs: null,
    start,
    navigate,
    refresh,
  };

  function currentHash() {
    return location.hash && location.hash !== "#" ? location.hash : "#/";
  }

  function render() {
    let hash = currentHash();
    if (hash === "#/welcome" && App.prefs.get("welcomeSeen")) {
      location.replace("#/");
      hash = "#/";
    }
    let route = ROUTES.find((r) => r.pattern.test(hash));
    if (!route) {
      location.replace("#/");
      route = ROUTES[0];
    }
    const match = hash.match(route.pattern) || [];
    const nav = $("#nav");
    nav.hidden = Boolean(route.hideNav);
    $$("[data-nav]", nav).forEach((link) => {
      if (link.dataset.nav === route.nav) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    O.MobileNav.setRoute(route);
    const ctx = {
      root: $("#view"),
      store: App.store,
      prefs: App.prefs,
      navigate,
      refresh,
      params: match.slice(1),
    };
    route.render(ctx);
  }

  function navigate(hash) {
    if (currentHash() === hash) render();
    else location.hash = hash;
  }

  function refresh() {
    render();
  }

  function start() {
    if (started) return;
    started = true;
    if (!App.store && O.Storage) {
      const onStorageError = () => O.UI.toast("Saved data was malformed and has been reset");
      App.store = O.Storage.create(localStorage, O.Date.todayISO(), onStorageError);
    }
    if (!App.prefs && O.Prefs) App.prefs = O.Prefs.create(localStorage);
    if (!App.prefs.get("welcomeSeen") && currentHash() !== "#/welcome") {
      location.replace("#/welcome");
    }
    wireNav();
    O.BackupActions.wireImport($("#import-file"), App.store, refresh);
    window.addEventListener("hashchange", render);
    render();
  }

  function handleAction(action) {
    if (action === "about") {
      O.UI.info(O.ViewInfo.about);
    } else if (action === "export") {
      O.BackupActions.createBackup(App.store);
    } else if (action === "import") {
      $("#import-file").click();
    }
  }

  function wireNav() {
    $("#nav").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (button) handleAction(button.dataset.action);
    });
    O.MobileNav.init(handleAction);
  }

  O.App = App;
  start();
})(globalThis.Outgoings = globalThis.Outgoings || {});
