(function (O) {
  "use strict";

  // Draft copy for review (D9).
  const HELP = [
    {
      heading: "Adding, editing and deleting debits",
      body: "Tap the ＋ button on the Debits screen to add a debit. Enter a payee and price, choose a due date and set how often it repeats in months (leave frequency blank for monthly). Remaining, Expires and Notes are optional for your own reference. Tap any debit card to edit it or delete it. Deleting asks for confirmation and cannot be undone.",
    },
    {
      heading: "Reading Results",
      body: "Results splits your money into Left Over, Budget and Debits. A debit counts if it is due on or before payday, whatever its frequency. The centre shows the next payday and the total of those upcoming debits. Left Over is what remains after upcoming debits and budget. Guided budget is 60% of what remains; turn Guided budget off in Settings to use a fixed budget. Negative amounts appear in red in the legend and are not drawn.",
    },
    {
      heading: "Settings",
      body: "First income, Second income and Other income set your income. Tick Two incomes to include the second income. Turn Guided budget off to set your own Fixed budget. Pay date is the day of the month you are paid, from 1 to 31; in shorter months payday falls on the last day.",
    },
    {
      heading: "Backup and import",
      body: "Create backup downloads all your debits as outgoings-backup.json. Import backup replaces all current debits with the file you choose; if the file is invalid, nothing changes. Older Android backup files are also accepted and converted. Preferences and income settings are not included in backups.",
    },
  ];

  const ABOUT = {
    title: "About",
    message: "Outgoings is a simple personal budget and bill tracker. Keep a list of regular debits, see what is due before payday, split your income into a budget and spending money, and back up your data as a JSON file.\n\nAll data is stored in this browser and nothing is sent over the network.",
  };

  function render(ctx) {
    const sections = HELP.map((section) =>
      `<h3>${section.heading}</h3><p>${section.body}</p>`).join("");
    ctx.root.innerHTML = `<section class="screen help">
      <h2 class="screen-title">Help</h2>
      <div class="help-body">${sections}</div>
    </section>`;
  }

  O.ViewInfo = { render, about: ABOUT };
})(globalThis.Outgoings = globalThis.Outgoings || {});
