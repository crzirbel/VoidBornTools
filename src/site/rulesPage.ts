// The /rules page: rulebook pages 16-19, from data/rules.ts and the roll
// tables in data/tables.ts.

import { RULE_SECTIONS } from "../data/rules";
import type { RuleBlock, RuleSection } from "../data/rules";
import { el, inline, rollTable, scrollToHash, sectionHeading, siteHeader, slug } from "./shared";

function renderBlock(block: RuleBlock, sectionId: string): HTMLElement {
  switch (block.type) {
    case "para": {
      const p = el("p");
      p.appendChild(inline(block.text));
      return p;
    }
    case "list": {
      const list = el(block.ordered ? "ol" : "ul");
      for (const item of block.items) {
        const li = el("li");
        li.appendChild(inline(item));
        list.appendChild(li);
      }
      return list;
    }
    case "defs": {
      const dl = el("dl", "defs");
      for (const row of block.rows) {
        const dt = el("dt", undefined, row.term);
        // Weapon traits get their own anchors so the store page can link to them.
        if (sectionId === "weapon-traits") dt.id = `trait-${slug(row.term)}`;
        const dd = el("dd");
        dd.appendChild(inline(row.text));
        dl.appendChild(dt);
        dl.appendChild(dd);
      }
      return dl;
    }
    case "modifiers": {
      const wrap = el("div", "modifiers");
      for (const col of block.columns) {
        const box = el("div");
        box.appendChild(el("h3", undefined, col.title));
        const tbl = el("table", "modifier-table");
        for (const [label, value] of col.rows) {
          const tr = el("tr");
          tr.appendChild(el("td", undefined, label));
          tr.appendChild(el("td", "num", value));
          tbl.appendChild(tr);
        }
        box.appendChild(tbl);
        wrap.appendChild(box);
      }
      return wrap;
    }
    case "grid": {
      const grid = el("div", "advance-grid");
      grid.style.gridTemplateColumns = `repeat(${block.columns}, 1fr)`;
      for (const item of block.items) grid.appendChild(el("span", undefined, item));
      return grid;
    }
    case "table": {
      const wrap = el("div");
      wrap.appendChild(el("p", "die-note", block.die));
      wrap.appendChild(rollTable(block.table, block.footnotes));
      return wrap;
    }
    case "statblock": {
      const wrap = el("div", "statblock");
      const stats = el("table", "data-table stat-table");
      const head = el("tr");
      const vals = el("tr");
      for (const [label, value] of block.stats) {
        head.appendChild(el("th", undefined, label));
        vals.appendChild(el("td", undefined, value));
      }
      stats.appendChild(head);
      stats.appendChild(vals);
      wrap.appendChild(stats);

      const weapons = el("table", "data-table");
      const wh = el("tr");
      for (const h of ["Weapon", "RNG", "ATK", "HIT", "DMG", "Traits"]) wh.appendChild(el("th", undefined, h));
      weapons.appendChild(wh);
      for (const row of block.weapons) {
        const tr = el("tr");
        for (const cell of row) tr.appendChild(el("td", undefined, cell));
        weapons.appendChild(tr);
      }
      wrap.appendChild(weapons);

      wrap.appendChild(el("h3", undefined, "Abilities & Wargear"));
      const abil = el("dl", "defs");
      for (const [name, text] of block.abilities) {
        abil.appendChild(el("dt", undefined, name));
        const dd = el("dd");
        dd.appendChild(inline(text));
        abil.appendChild(dd);
      }
      wrap.appendChild(abil);
      return wrap;
    }
  }
}

function renderSection(section: RuleSection): HTMLElement {
  const sec = el("section", "rule-section");
  sec.id = section.id;
  sec.appendChild(sectionHeading("h2", section.title, section.id, section.page));
  if (section.note) sec.appendChild(el("p", "house-note", section.note));
  for (const block of section.blocks) sec.appendChild(renderBlock(block, section.id));
  return sec;
}

function sectionText(section: RuleSection): string {
  return (document.getElementById(section.id)?.textContent ?? "").toLowerCase();
}

function init() {
  const app = document.getElementById("app")!;
  app.className = "site";
  app.textContent = "";

  const search = el("input");
  search.placeholder = "Search rules";
  search.setAttribute("aria-label", "Search rules");
  app.appendChild(siteHeader("rules", search));

  const layout = el("div", "site-layout");

  // Contents: a sticky sidebar on wide screens, a collapsible menu on phones.
  const toc = el("details", "toc");
  toc.open = window.matchMedia("(min-width: 860px)").matches;
  toc.appendChild(el("summary", undefined, "Contents"));
  const tocList = el("ol");
  const tocLinks = new Map<string, HTMLElement>();
  for (const section of RULE_SECTIONS) {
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
  const title = el("h1", "page-title", "Rules");
  main.appendChild(title);
  main.appendChild(
    el(
      "p",
      "page-intro",
      "From the Departmento Colonia rulebook, pages 16-19. Roll buttons here are just for reference; they don't post to the Owlbear log."
    )
  );
  for (const section of RULE_SECTIONS) main.appendChild(renderSection(section));
  const empty = el("p", "empty-state", "No rules match your search.");
  empty.hidden = true;
  main.appendChild(empty);
  layout.appendChild(main);
  app.appendChild(layout);

  // Search hides whole sections that don't mention every word typed.
  search.addEventListener("input", () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const section of RULE_SECTIONS) {
      const match = words.every((w) => sectionText(section).includes(w));
      document.getElementById(section.id)!.hidden = !match;
      tocLinks.get(section.id)!.hidden = !match;
      if (match) shown += 1;
    }
    empty.hidden = shown > 0;
  });

  scrollToHash();
}

init();
