type ChangelogEntry = {
  version: string;
  notes: string[];
};

const CHANGELOG: ChangelogEntry[] = [
  {
    version: "v1.6",
    notes: [
      "New Character Creation page on void-born.com: the rulebook's character creation, with a Roll button on every table",
      "Roll a full colonist there and download it as a file to import on your Sheet tab, or open it in the Editor first",
    ],
  },
  {
    version: "v1.5",
    notes: [
      "Every player has a second sheet slot for a second character. Switch with the 1 and 2 buttons above your sheet",
      "Disease flips are per character: each of your characters flips on its own",
      "The Arbitrator's Roster shows both characters and marks the one being played",
    ],
  },
  {
    version: "v1.4",
    notes: [
      "Every player now gets a notification for every roll, even with the extension closed",
      "The Log is stored on void-born.com, so it no longer uses up room space. It keeps the last 100 rolls",
      "Tick \"Spend Luck (+1 die)\" before an attribute test or an ATK to spend a Luck token for an extra die. The Arbitrator's NPC sheets get \"Spend Chaos (+1 die)\" instead. The box is greyed out when there's no token to flip",
      "After an ATK with critical hits or fails, buttons appear to roll the matching table. A failed TGH test offers the Injury Table",
      "The catalogs show each item's price. Buy adds the item and takes the gold from your sheet",
      "Fixed several sync, token and modifier bugs",
    ],
  },
  {
    version: "v1.3",
    notes: [
      "Added Sessions. The Arbitrator rolls the outbreak and the weather, and each player flips to see if they catch the disease (-1 to a stat for the session)",
      "The Arbitrator can flip for absent players, cure anyone and end the session",
    ],
  },
  {
    version: "v1.2",
    notes: [
      "Added searchable Rules and Store pages on void-born.com",
      "Added a d2 (coin flip) to the Dice Roller",
      "The catalogs now use the Store data, which fixed a few wrong entries",
    ],
  },
  {
    version: "v1.1",
    notes: [
      "Added Inventory, plus Equipped and Effects on Wargear. Equipped armor, fields and shields now set SAV",
      "Added the Scatter Direction wheel",
      "Added 4 private sheet slots for the Arbitrator",
    ],
  },
  {
    version: "v1.0",
    notes: [
      "Added the shared Luck & Chaos token pool, replacing the Luck Coin",
      "Renamed \"GM\" to \"Arbitrator\" everywhere",
      "Fixed JSON import and export",
    ],
  },
  {
    version: "v0.9",
    notes: ["Added extra DMG dice per hit and the Charge button"],
  },
  {
    version: "v0.8",
    notes: ["Added the Dice Roller"],
  },
  {
    version: "v0.7",
    notes: ["Added this About tab and moved to void-born.com"],
  },
  {
    version: "v0.6",
    notes: ["Added JPEG export and the Arbitrator's Roster tab"],
  },
  {
    version: "v0.5",
    notes: ["Added the weapon, wargear and ability catalogs, with automatic ability bonuses"],
  },
  {
    version: "v0.4",
    notes: ["Added Pop Out"],
  },
  {
    version: "v0.3",
    notes: ["Added the shared Log and the Tables tab"],
  },
  {
    version: "v0.2",
    notes: ["Added ATK, DMG and attribute rolls"],
  },
  {
    version: "v0.1",
    notes: ["First character sheet"],
  },
];

export function renderAbout(container: HTMLElement) {
  container.innerHTML = "";

  const overview = document.createElement("div");
  overview.className = "panel";

  const title = document.createElement("h2");
  title.textContent = "About Void Born Tools";
  overview.appendChild(title);

  const intro = document.createElement("p");
  intro.textContent =
    "Your character sheet, dice and shared tables for Void Born games on Owlbear Rodeo.";
  overview.appendChild(intro);

  const sections: { heading: string; body: string }[] = [
    {
      heading: "Sheet",
      body: "Your character. The 1 and 2 buttons at the top switch between your two characters. Click an attribute box or a weapon's Roll button to roll a D10. A 1 is a Critical Hit and a 0 is a Critical Fail. Edit unlocks the fields; Lock keeps them safe while you roll.",
    },
    {
      heading: "Tables",
      body: "The roll tables, the Charge calculator, the Luck & Chaos tokens and a Dice Roller (d2 to d100). Every result goes to the Log.",
    },
    {
      heading: "Sessions",
      body: "The Arbitrator presses Begin Session on the Tables tab to roll the outbreak and the weather. Each character then flips on its Sheet tab (a player with two characters flips once for each). Heads means -1 to the listed stat for that character until the session ends or they're cured.",
    },
    {
      heading: "Log",
      body: "Every roll made in the room. Everyone sees it; the Arbitrator can clear it.",
    },
    {
      heading: "Roster",
      body: "Arbitrator only. A read-only view of the party.",
    },
    {
      heading: "Catalogs",
      body: "\"Add From Catalog\" on the Sheet tab lists weapons, wargear and abilities with their prices. Add is free; Buy takes the gold.",
    },
    {
      heading: "Pop Out & Export",
      body: "Pop Out opens your sheet in its own window. Export saves it as a JPEG.",
    },
  ];

  for (const section of sections) {
    const h3 = document.createElement("h3");
    h3.textContent = section.heading;
    h3.style.marginBottom = "0.15rem";
    overview.appendChild(h3);

    const p = document.createElement("p");
    p.style.marginTop = "0";
    p.textContent = section.body;
    overview.appendChild(p);
  }

  container.appendChild(overview);

  const changelogPanel = document.createElement("div");
  changelogPanel.className = "panel";

  const changelogTitle = document.createElement("h2");
  changelogTitle.textContent = "Change Log";
  changelogPanel.appendChild(changelogTitle);

  for (const entry of CHANGELOG) {
    const versionHeader = document.createElement("h3");
    versionHeader.textContent = entry.version;
    versionHeader.style.marginBottom = "0.15rem";
    changelogPanel.appendChild(versionHeader);

    const list = document.createElement("ul");
    list.style.marginTop = "0";
    list.style.paddingLeft = "1.2rem";
    for (const note of entry.notes) {
      const li = document.createElement("li");
      li.textContent = note;
      list.appendChild(li);
    }
    changelogPanel.appendChild(list);
  }

  container.appendChild(changelogPanel);

  // Reference pages on void-born.com (opened in a new tab).
  const refPanel = document.createElement("div");
  refPanel.className = "panel";
  const refTitle = document.createElement("h2");
  refTitle.textContent = "Character Creation, Rules & Store";
  refPanel.appendChild(refTitle);
  const refHint = document.createElement("div");
  refHint.className = "empty-state";
  refHint.style.padding = "0 0 0.5rem";
  refHint.style.textAlign = "left";
  refHint.textContent = "The rulebook's character creation, rules, tables and Buy Gear lists, searchable, in a new tab. Character Creation can roll a whole colonist and save it as a file to import.";
  refPanel.appendChild(refHint);
  const refRow = document.createElement("div");
  refRow.className = "dice-action-row";
  for (const [label, path] of [
    ["Character Creation", "create"],
    ["Open Rules", "rules"],
    ["Open Store", "store"],
  ] as const) {
    const btn = document.createElement("button");
    btn.className = "btn";
    btn.textContent = label;
    btn.addEventListener("click", () => window.open(`${location.origin}/${path}`, "_blank"));
    refRow.appendChild(btn);
  }
  refPanel.appendChild(refRow);
  container.appendChild(refPanel);

  const feedbackPanel = document.createElement("div");
  feedbackPanel.className = "panel";

  const feedbackHint = document.createElement("div");
  feedbackHint.className = "empty-state";
  feedbackHint.style.padding = "0 0 0.5rem";
  feedbackHint.style.textAlign = "left";
  feedbackHint.textContent = "Found a bug or have an idea? Let us know.";
  feedbackPanel.appendChild(feedbackHint);

  const feedbackBtn = document.createElement("button");
  feedbackBtn.className = "btn";
  feedbackBtn.textContent = "Submit Feedback";
  feedbackBtn.addEventListener("click", () => {
    window.open(`${location.origin}/feedback.html`, "_blank");
  });
  feedbackPanel.appendChild(feedbackBtn);

  container.appendChild(feedbackPanel);
}