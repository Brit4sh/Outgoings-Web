(function (O) {
  "use strict";

  // Draft copy and emoji art for review (D9).
  const SLIDES = [
    {
      icon: "💷",
      title: "Welcome to Outgoings",
      description: "Keep track of your bills, see what is due before payday, and plan the rest of your money with confidence.",
    },
    {
      icon: "➕",
      title: "Add your debits",
      description: "Add each regular payment with its price, due date and how often it repeats. You can edit or remove them at any time.",
    },
    {
      icon: "💳",
      title: "Set your pay date",
      description: "Enter your income and pay date in Settings. Outgoings counts everything due on or before your next payday.",
    },
    {
      icon: "📊",
      title: "See where your money goes",
      description: "Results shows your upcoming debits, budget and left-over spending as a simple chart. Back up or restore your data whenever you like.",
    },
  ];

  function render(ctx) {
    let index = 0;
    ctx.root.innerHTML = `<section class="screen welcome"></section>`;
    const box = ctx.root.querySelector(".welcome");

    function finish() {
      ctx.prefs.save({ welcomeSeen: true });
      ctx.navigate("#/");
    }

    function show() {
      const slide = SLIDES[index];
      const last = index === SLIDES.length - 1;
      const dots = SLIDES.map((_, i) => `<span class="dot${i === index ? " active" : ""}"></span>`).join("");
      box.innerHTML = `<div class="welcome-art" aria-hidden="true">${slide.icon}</div>
        <h2 class="welcome-title">${slide.title}</h2>
        <p class="welcome-text">${slide.description}</p>
        <div class="welcome-dots" aria-hidden="true">${dots}</div>
        <div class="welcome-actions">
          ${last ? "" : `<button type="button" class="btn" data-action="skip">Skip</button>`}
          <button type="button" class="btn btn-primary" data-action="next">${last ? "GOT IT" : "Next"}</button>
        </div>`;
      const skip = box.querySelector('[data-action="skip"]');
      if (skip) skip.addEventListener("click", finish);
      box.querySelector('[data-action="next"]').addEventListener("click", () => {
        if (last) finish();
        else {
          index += 1;
          show();
        }
      });
    }

    show();
  }

  O.ViewWelcome = { render };
})(globalThis.Outgoings = globalThis.Outgoings || {});
