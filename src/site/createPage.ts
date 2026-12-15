// The /create page: character creation, rulebook pages 4-10 (data/creation.ts
// and the Role ability tables in data/abilities.ts), plus a colonist roller
// that exports a sheet the extension can import or the Editor can open.

import { ABILITY_CATALOG } from "../data/abilities";
import {
  BACKGROUND,
  BOND_KINDS,
  BOND_TYPES,
  BONDS_INTRO,
  CENTRAL_BUILDINGS,
  CENTRAL_BUILDING_INTRO,
  COLONY_INTRO,
  CREATION_STEPS,
  DEFINING_TRAIT,
  FEMININE_NAME,
  HANDLE,
  MASCULINE_NAME,
  OLD_INJURY,
  OTHER_STRUCTURES,
  OTHER_STRUCTURE_INTRO,
  ROLES,
  ROLE_INTRO,
  SPECIES,
  SPECIES_INTRO,
  SURNAME,
  TITHE,
  TRINKET,
  gridCell,
  gridColumn,
  speciesFor,
  titheFor,
} from "../data/creation";
import type { D100Grid, TownEntry } from "../data/creation";
import { rollColonist, stepText } from "../colonist";
import type { NameStyle, RolledColonist } from "../colonist";
import { downloadSheetJson, serializeSheet } from "../jsonio";
import { rollD10 } from "../dice";
import { EDITOR_HANDOFF_KEY } from "../editorHandoff";
import { el, inline, rollButton, scrollToHash, sectionHeading, siteHeader } from "./shared";

interface PageSection {
  id: string;
  title: string;
  /** First rulebook page, for the "Rulebook p. N" tag (none for the roller). */
  page?: number;
  build: () => HTMLElement[];
}

// ---- Table builders -------------------------------------------------------------

/** A D100 grid: tens digit = row, ones digit = column. Roll highlights the cell. */
function gridTable(grid: D100Grid): HTMLElement {
  const holder = el("div", "roll-table");
  holder.appendChild(el("p", "die-note", grid.intro));
  const scroll = el("div", "table-scroll");
  const table = el("table", "data-table matrix-table");
  const head = el("tr");
  head.appendChild(el("th"));
  for (const c of grid.columns) head.appendChild(el("th", "num", c));
  const thead = el("thead");
  thead.appendChild(head);
  table.appendChild(thead);
  const body = el("tbody");
  const cells: HTMLElement[][] = [];
  grid.rows.forEach((row, i) => {
    const tr = el("tr");
    tr.appendChild(el("td", "range", String(i * 10).padStart(2, "0")));
    cells.push(row.map((c) => tr.appendChild(el("td", "num", c))));
    body.appendChild(tr);
  });
  if (grid.footer) {
    const tr = el("tr", "matrix-footer");
    grid.footer.forEach((c, i) => tr.appendChild(el("td", i === 0 ? "range" : "num", c)));
    body.appendChild(tr);
  }
  table.appendChild(body);
  holder.appendChild(
    rollButton(
      "D100",
      (roll) => cells[Math.floor(roll / 10)][gridColumn(grid.columns, roll)],
      (roll) => {
        const col = gridColumn(grid.columns, roll);
        const stat = grid.footer ? ` (${grid.footer[col + 1]})` : "";
        return `${String(roll).padStart(2, "0")}: ${gridCell(grid, roll)}${stat}`;
      }
    )
  );
  scroll.appendChild(table);
  holder.appendChild(scroll);
  return holder;
}

/** A D10 table of named entries (rows 0-9). `dice` = 2 rolls two D10s ("roll 2D10"). */
function d10Table(intro: string, entries: { roll: number; name: string; text: string }[], dice = 1): HTMLElement {
  const holder = el("div", "roll-table");
  holder.appendChild(el("p", "die-note", intro));
  const table = el("table", "data-table");
  const body = el("tbody");
  const rows: HTMLElement[] = [];
  for (const e of entries) {
    const tr = el("tr");
    tr.appendChild(el("td", "range", String(e.roll)));
    const td = el("td");
    td.appendChild(el("strong", undefined, e.name));
    td.appendChild(document.createTextNode(" "));
    td.appendChild(inline(e.text));
    tr.appendChild(td);
    body.appendChild(tr);
    rows.push(tr);
  }
  table.appendChild(body);
  if (dice === 1) {
    holder.appendChild(
      rollButton(
        "D10",
        (roll) => rows[roll],
        (roll) => `${roll}: ${entries[roll].name}`
      )
    );
  } else {
    holder.appendChild(multiRollButton(rows, entries, dice));
  }
  holder.appendChild(table);
  return holder;
}

/** "Roll 2D10": rolls several D10s and highlights every matching row. */
function multiRollButton(rows: HTMLElement[], entries: TownEntry[], count: number): HTMLElement {
  const wrap = el("div", "roll-control");
  const btn = el("button", "btn secondary small", `Roll ${count}D10`);
  btn.type = "button";
  const out = el("span", "roll-result");
  out.setAttribute("aria-live", "polite");
  btn.addEventListener("click", () => {
    rows.forEach((r) => r.classList.remove("rolled"));
    const rolls = Array.from({ length: count }, () => rollD10());
    rolls.forEach((r) => rows[r].classList.add("rolled"));
    rows[rolls[0]].scrollIntoView({ block: "nearest", behavior: "smooth" });
    out.textContent = rolls.map((r) => `${r}: ${entries[r].name}`).join(" · ");
  });
  wrap.appendChild(btn);
  wrap.appendChild(out);
  return wrap;
}

function para(text: string, className?: string): HTMLElement {
  const p = el("p", className);
  p.appendChild(inline(text));
  return p;
}

// ---- Colonist roller -------------------------------------------------------------

function buildRoller(): HTMLElement[] {
  const panel = el("div", "colonist-panel");
  panel.appendChild(
    para(
      "Rolls every table below in order (Species, Defining Trait, Background, Old Injury, Role and Ability, Name, Bonds, Trinket) and builds a sheet. Download it and use **Import JSON** on your Sheet tab in Owlbear, or open it in the Editor to change it first. Gear isn't rolled: buy it from the Store."
    )
  );

  const controls = el("div", "colonist-controls");
  const label = el("label", undefined, "Name ");
  const select = el("select");
  for (const [value, text] of [
    ["any", "Any"],
    ["masculine", "Masculine"],
    ["feminine", "Feminine"],
  ] as const) {
    const opt = el("option", undefined, text);
    opt.value = value;
    select.appendChild(opt);
  }
  label.appendChild(select);
  controls.appendChild(label);
  const rollBtn = el("button", "btn", "Roll a full colonist");
  rollBtn.type = "button";
  controls.appendChild(rollBtn);
  panel.appendChild(controls);

  const result = el("div", "colonist-result");
  result.setAttribute("aria-live", "polite");
  panel.appendChild(result);

  rollBtn.addEventListener("click", () => {
    const rolled = rollColonist(select.value as NameStyle);
    renderColonist(result, rolled);
    rollBtn.textContent = "Roll again";
  });
  return [panel];
}

function renderColonist(container: HTMLElement, rolled: RolledColonist) {
  const { sheet, steps } = rolled;
  container.textContent = "";

  const title = el("h3", "colonist-name", sheet.handle ? `${sheet.name} "${sheet.handle}"` : sheet.name);
  container.appendChild(title);
  container.appendChild(el("p", "colonist-sub", `${sheet.species} · ${sheet.past} · ${sheet.gold} Gold`));

  const stats = el("table", "data-table stat-table");
  const head = el("tr");
  const vals = el("tr");
  for (const [label, value] of [
    ["MOV", `${sheet.mov}"`],
    ["STR", sheet.str],
    ["AGL", sheet.agl],
    ["TGH", sheet.tgh],
    ["INT", sheet.int],
    ["WIL", sheet.wil],
    ["PRS", sheet.prs],
    ["FGT", `${sheet.fgt}D`],
  ] as const) {
    head.appendChild(el("th", undefined, label));
    vals.appendChild(el("td", undefined, String(value)));
  }
  stats.appendChild(head);
  stats.appendChild(vals);
  container.appendChild(stats);

  const dl = el("dl", "defs");
  const add = (term: string, text: string) => {
    dl.appendChild(el("dt", undefined, term));
    const dd = el("dd");
    dd.appendChild(inline(text));
    dl.appendChild(dd);
  };
  add("Trait", sheet.trait);
  add("Injuries", sheet.injuries);
  for (const a of sheet.abilities) add(a.name, a.description);
  add("Bonds", sheet.bonds);
  add("Trinket", sheet.trinket);
  container.appendChild(dl);

  const log = el("details", "colonist-log");
  log.appendChild(el("summary", undefined, "Every roll"));
  const ol = el("ol");
  for (const s of steps) ol.appendChild(el("li", undefined, stepText(s)));
  log.appendChild(ol);
  container.appendChild(log);

  const actions = el("div", "colonist-actions");
  const dl1 = el("button", "btn", "Download JSON");
  dl1.type = "button";
  dl1.addEventListener("click", () => downloadSheetJson(sheet));
  const edit = el("button", "btn secondary", "Open in Editor");
  edit.type = "button";
  edit.title = "Opens this colonist in the sheet Editor in a new tab, to change it and save the JSON";
  edit.addEventListener("click", () => {
    try {
      localStorage.setItem(EDITOR_HANDOFF_KEY, serializeSheet(sheet));
    } catch {
      alert("This browser blocked saving the colonist for the Editor. Use Download JSON, then Load JSON File in the Editor.");
      return;
    }
    window.open("editor", "_blank");
  });
  actions.appendChild(dl1);
  actions.appendChild(edit);
  container.appendChild(actions);
}

// ---- Sections ---------------------------------------------------------------------

const SECTIONS: PageSection[] = [
  {
    id: "the-colony",
    title: "The Colony",
    page: 4,
    build: () => {
      const out: HTMLElement[] = COLONY_INTRO.map((t) => para(t));
      const steps = el("ol", "step-cards");
      for (const step of CREATION_STEPS) {
        const li = el("li");
        li.appendChild(el("h3", undefined, step.title));
        for (const t of step.paragraphs) li.appendChild(para(t));
        const a = el("a", undefined, `${step.link.label} →`);
        a.href = step.link.href;
        li.appendChild(a);
        steps.appendChild(li);
      }
      out.push(steps);
      return out;
    },
  },
  { id: "roll-a-colonist", title: "Roll a Colonist", build: buildRoller },
  {
    id: "create-your-colonist",
    title: "Create Your Colonist",
    page: 5,
    build: () => {
      const species = el("div", "roll-table");
      species.appendChild(el("h3", undefined, "Species"));
      species.appendChild(el("p", "die-note", SPECIES_INTRO));
      const table = el("table", "data-table species-table");
      const head = el("tr");
      for (const h of ["", "", "Mov", "STR", "AGL", "TGH", "INT", "WIL", "PRS", "FGT"]) head.appendChild(el("th", undefined, h));
      const thead = el("thead");
      thead.appendChild(head);
      table.appendChild(thead);
      const body = el("tbody");
      const rows = SPECIES.map((s) => {
        const tr = el("tr");
        tr.appendChild(el("td", "range", s.range[0] === s.range[1] ? String(s.range[0]) : `${s.range[0]}-${s.range[1]}`));
        tr.appendChild(el("td", "species-text", s.text));
        const st = s.stats;
        for (const v of [`${st.mov}”`, st.str, st.agl, st.tgh, st.int, st.wil, st.prs, `${st.fgt}D`]) tr.appendChild(el("td", "num", String(v)));
        body.appendChild(tr);
        return tr;
      });
      table.appendChild(body);
      species.appendChild(
        rollButton(
          "D10",
          (roll) => rows[SPECIES.indexOf(speciesFor(roll))],
          (roll) => `${roll}: ${speciesFor(roll).name}`
        )
      );
      const scroll = el("div", "table-scroll");
      scroll.appendChild(table);
      species.appendChild(scroll);

      const out: HTMLElement[] = [species];
      for (const grid of [DEFINING_TRAIT, BACKGROUND, OLD_INJURY]) {
        out.push(el("h3", undefined, grid.title));
        out.push(gridTable(grid));
      }
      return out;
    },
  },
  {
    id: "choose-your-role",
    title: "Choose Your Role",
    page: 6,
    build: () => {
      const out: HTMLElement[] = [];
      out.push(
        d10Table(
          ROLE_INTRO,
          ROLES.map((r) => ({ roll: r.roll, name: r.name, text: r.text }))
        )
      );
      for (const role of ROLES) {
        const sub = el("div", "role-block");
        sub.id = `role-${role.name.toLowerCase()}`;
        sub.appendChild(el("h3", undefined, `${role.roll}. ${role.name}`));
        const abilities = ABILITY_CATALOG.filter((a) => a.role === role.name).sort((a, b) => a.roll - b.roll);
        sub.appendChild(
          d10Table(
            role.text,
            abilities.map((a) => ({ roll: a.roll, name: a.name, text: a.description }))
          )
        );
        out.push(sub);
      }
      out.push(
        el(
          "p",
          "footnote",
          "Two abilities use this group's wording instead of the rulebook's: Haggler says Arbitrator (the book says GM), and Machine Spirit says \"You may use\" (the book says \"You make use\")."
        )
      );
      return out;
    },
  },
  {
    id: "name-generator",
    title: "Name Generator",
    page: 8,
    build: () =>
      [MASCULINE_NAME, FEMININE_NAME, SURNAME, HANDLE].flatMap((grid) => [el("h3", undefined, grid.title), gridTable(grid)]),
  },
  {
    id: "develop-bonds",
    title: "Develop Bonds",
    page: 9,
    build: () => {
      const out: HTMLElement[] = [para(BONDS_INTRO)];
      out.push(
        d10Table(
          "Roll D10 for each Bond:",
          BOND_TYPES.map((name, roll) => ({ roll, name, text: "" }))
        )
      );
      const dl = el("dl", "defs");
      for (const kind of BOND_KINDS) {
        dl.appendChild(el("dt", undefined, `${kind.title.toUpperCase()}:`));
        const dd = el("dd");
        dd.appendChild(inline(kind.text));
        dl.appendChild(dd);
      }
      out.push(dl);
      out.push(el("h3", undefined, TRINKET.title));
      out.push(gridTable(TRINKET));
      return out;
    },
  },
  {
    id: "build-your-town",
    title: "Build Your Town",
    page: 10,
    build: () => {
      const out: HTMLElement[] = [];
      out.push(el("h3", undefined, "Central Building"));
      out.push(d10Table(CENTRAL_BUILDING_INTRO, CENTRAL_BUILDINGS, 2));
      out.push(el("h3", undefined, "Other Structure"));
      out.push(d10Table(OTHER_STRUCTURE_INTRO, OTHER_STRUCTURES, 2));

      out.push(el("h3", undefined, "Tithe"));
      const tithe = el("div", "roll-table");
      tithe.appendChild(el("p", "die-note", TITHE.intro));
      const table = el("table", "data-table matrix-table");
      const head = el("tr");
      head.appendChild(el("th"));
      for (const c of TITHE.columns) head.appendChild(el("th", "num", c));
      const thead = el("thead");
      thead.appendChild(head);
      table.appendChild(thead);
      const body = el("tbody");
      const cells = TITHE.rows.map((row) => {
        const tr = el("tr");
        tr.appendChild(el("td", "range", row.label));
        const tds = row.cells.map((c) => tr.appendChild(el("td", "num", c)));
        body.appendChild(tr);
        return tds;
      });
      table.appendChild(body);
      tithe.appendChild(
        rollButton(
          "D100",
          (roll) => cells[Math.floor(roll / 20)][gridColumn(TITHE.columns, roll)],
          (roll) => `${String(roll).padStart(2, "0")}: ${titheFor(roll)}`
        )
      );
      const scroll = el("div", "table-scroll");
      scroll.appendChild(table);
      tithe.appendChild(scroll);
      out.push(tithe);

      const note = el("p", "house-note");
      note.appendChild(document.createTextNode("The Recent Outbreak and Weather tables from this page are on the Rules page: "));
      const a1 = el("a", undefined, "Recent Outbreak");
      a1.href = "rules#recent-outbreak";
      const a2 = el("a", undefined, "Weather");
      a2.href = "rules#weather";
      note.appendChild(a1);
      note.appendChild(document.createTextNode(", "));
      note.appendChild(a2);
      note.appendChild(document.createTextNode("."));
      out.push(note);
      return out;
    },
  },
];

function init() {
  const app = document.getElementById("app")!;
  app.className = "site";
  app.textContent = "";

  const search = el("input");
  search.placeholder = "Search character creation";
  search.setAttribute("aria-label", "Search character creation");
  app.appendChild(siteHeader("create", search));

  const layout = el("div", "site-layout");

  const toc = el("details", "toc");
  toc.open = window.matchMedia("(min-width: 860px)").matches;
  toc.appendChild(el("summary", undefined, "Contents"));
  const tocList = el("ol");
  const tocLinks = new Map<string, HTMLElement>();
  for (const section of SECTIONS) {
    const li = el("li");
    const a = el("a", undefined, section.title);
    a.href = `#${section.id}`;
    a.addEventListener("click", () => {
      if (!window.matchMedia("(min-width: 860px)").matches) toc.open = false;
    });
    li.appendChild(a);
    tocList.appendChild(li);
    tocLinks.set(section.id, li);
  }
  toc.appendChild(tocList);
  layout.appendChild(toc);

  const main = el("main", "site-main");
  main.id = "top";
  main.appendChild(el("h1", "page-title", "Character Creation"));
  main.appendChild(
    el(
      "p",
      "page-intro",
      "From the Departmento Colonia rulebook, pages 4-10. Roll buttons here are just for reference; they don't post to the Owlbear log."
    )
  );
  for (const section of SECTIONS) {
    const sec = el("section", "rule-section");
    sec.id = section.id;
    sec.appendChild(sectionHeading("h2", section.title, section.id, section.page));
    for (const node of section.build()) sec.appendChild(node);
    main.appendChild(sec);
  }
  const empty = el("p", "empty-state", "Nothing matches your search.");
  empty.hidden = true;
  main.appendChild(empty);
  layout.appendChild(main);
  app.appendChild(layout);

  // Search hides whole sections that don't mention every word typed.
  search.addEventListener("input", () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const section of SECTIONS) {
      const node = document.getElementById(section.id)!;
      const text = (node.textContent ?? "").toLowerCase();
      const match = words.every((w) => text.includes(w));
      node.hidden = !match;
      tocLinks.get(section.id)!.hidden = !match;
      if (match) shown += 1;
    }
    empty.hidden = shown > 0;
  });

  scrollToHash();
}

init();
