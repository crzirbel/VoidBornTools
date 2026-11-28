// The /store page: rulebook pages 12-15 ("Buy Gear"), from data/store.ts.

import { COLD_MARKET_INTRO, DAEMON_TRAITS, STORE_INTRO, STORE_SECTIONS } from "../data/store";
import type { Cell, StoreSection } from "../data/store";
import { RULE_SECTIONS } from "../data/rules";
import { el, rollButton, scrollToHash, sectionHeading, siteHeader, slug } from "./shared";

interface Column {
  label: string;
  key: string;
  numeric?: boolean;
  traits?: boolean;
}

const WEAPON_COLUMNS: Column[] = [
  { label: "Name", key: "name" },
  { label: "Gold", key: "gold", numeric: true },
  { label: "RNG", key: "rng" },
  { label: "ATK", key: "atk" },
  { label: "HIT", key: "hit" },
  { label: "DMG", key: "dmg", numeric: true },
  { label: "Traits", key: "traits", traits: true },
];
const DESC_COLUMNS: Column[] = [
  { label: "Name", key: "name" },
  { label: "Gold", key: "gold", numeric: true },
  { label: "Description", key: "description" },
];
const VEHICLE_COLUMNS: Column[] = [
  { label: "Vehicle", key: "name" },
  { label: "Gold", key: "gold", numeric: true },
  { label: "MOV", key: "mov", numeric: true },
  { label: "STR", key: "str", numeric: true },
  { label: "AGL", key: "agl", numeric: true },
  { label: "TGH", key: "tgh", numeric: true },
  { label: "FGT", key: "fgt" },
  { label: "SAV", key: "sav", numeric: true },
  { label: "Seats", key: "seats", numeric: true },
  { label: "Traits", key: "traits", traits: true },
];

/** Trait names defined on the rules page (Blast, Burn, ... Web), for linking. */
const TRAIT_NAMES = new Set(
  (RULE_SECTIONS.find((s) => s.id === "weapon-traits")?.blocks ?? []).flatMap((b) =>
    b.type === "defs" ? b.rows.map((r) => r.term.toLowerCase()) : []
  )
);

const cellText = (cell: Cell): string => (Array.isArray(cell) ? cell.join(" / ") : cell);
const goldValue = (gold: string): number => Number.parseInt(gold, 10) || 0;
/** Sort key for numeric columns; "-" and other non-numbers sort last. */
const numberValue = (cell: Cell): number => {
  const n = Number.parseFloat(cellText(cell).replace(/^\+/, ""));
  return Number.isNaN(n) ? Number.POSITIVE_INFINITY : n;
};

/** Traits cell: each trait that the rules page defines links to its definition there. */
function traitsCell(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  text.split(/(,\s*)/).forEach((part) => {
    const name = part.trim().split(/\s/)[0]?.toLowerCase() ?? "";
    if (TRAIT_NAMES.has(name)) {
      const a = el("a", "trait-link", part);
      a.href = `rules#trait-${slug(name)}`;
      a.title = `What ${part.trim()} does`;
      frag.appendChild(a);
    } else {
      frag.appendChild(document.createTextNode(part));
    }
  });
  return frag;
}

function fillCell(td: HTMLElement, cell: Cell, col: Column) {
  const values = Array.isArray(cell) ? cell : [cell];
  values.forEach((value, i) => {
    if (i > 0) td.appendChild(el("br"));
    if (col.traits) td.appendChild(traitsCell(value));
    else td.appendChild(document.createTextNode(value));
  });
}

interface RenderedRow {
  tr: HTMLTableRowElement;
  gold: number;
  text: string;
}
const sectionEls: { section: HTMLElement; rows: RenderedRow[]; group: string | null; coldMarket: boolean }[] = [];

function renderTable(section: StoreSection): { element: HTMLElement; rows: RenderedRow[] } {
  const columns = section.kind === "weapon" ? WEAPON_COLUMNS : section.kind === "vehicle" ? VEHICLE_COLUMNS : DESC_COLUMNS;
  const wrap = el("div", "table-scroll");
  const table = el("table", `data-table store-table kind-${section.kind}`);
  const thead = el("thead");
  const headRow = el("tr");
  const tbody = el("tbody");
  const records = section.rows as unknown as Record<string, Cell>[];
  const rendered: RenderedRow[] = records.map((record) => {
    const tr = el("tr");
    for (const col of columns) {
      const td = el("td", col.numeric ? "num" : col.key === "name" ? "name" : "");
      fillCell(td, record[col.key] ?? "", col);
      tr.appendChild(td);
    }
    const text = Object.values(record).map(cellText).join(" ").toLowerCase();
    return { tr, gold: goldValue(String(record.gold)), text };
  });
  rendered.forEach((r) => tbody.appendChild(r.tr));

  // Click a heading to sort by it; click again to reverse. Gold and the
  // stat columns sort as numbers; the original PDF order is the default.
  let sortKey: string | null = null;
  let ascending = true;
  columns.forEach((col) => {
    const th = el("th", col.numeric ? "num" : undefined);
    const btn = el("button", "sort-btn", col.label);
    btn.type = "button";
    btn.title = `Sort by ${col.label}`;
    btn.addEventListener("click", () => {
      ascending = sortKey === col.key ? !ascending : true;
      sortKey = col.key;
      headRow.querySelectorAll("th").forEach((h) => h.removeAttribute("aria-sort"));
      th.setAttribute("aria-sort", ascending ? "ascending" : "descending");
      const order = rendered
        .map((r, i) => ({ r, record: records[i] }))
        .sort((a, b) => {
          const av = a.record[col.key] ?? "";
          const bv = b.record[col.key] ?? "";
          const cmp = col.numeric
            ? numberValue(av) - numberValue(bv)
            : cellText(av).localeCompare(cellText(bv), undefined, { numeric: true });
          return ascending ? cmp : -cmp;
        });
      order.forEach(({ r }) => tbody.appendChild(r.tr));
    });
    th.appendChild(btn);
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);
  table.appendChild(tbody);
  wrap.appendChild(table);
  return { element: wrap, rows: rendered };
}

function renderDaemonTraits(): HTMLElement {
  const sec = el("section", "store-section");
  sec.id = "daemon-traits";
  sec.appendChild(sectionHeading("h3", "Daemon Traits", "daemon-traits", 15));
  sec.appendChild(el("p", "die-note", "D10"));
  const table = el("table", "data-table");
  const rows = new Map<number, HTMLElement>();
  for (const t of DAEMON_TRAITS) {
    const tr = el("tr");
    tr.appendChild(el("td", "range", String(t.roll)));
    tr.appendChild(el("td", "name", t.name));
    tr.appendChild(el("td", undefined, t.desc));
    table.appendChild(tr);
    rows.set(t.roll, tr);
  }
  sec.appendChild(
    rollButton(
      "D10",
      (roll) => rows.get(roll),
      (roll) => `${roll}: ${DAEMON_TRAITS.find((t) => t.roll === roll)?.name ?? ""}`
    )
  );
  sec.appendChild(table);
  return sec;
}

/** Top-level groups for the category bar, in page order. Cold Market sections share one entry. */
function navGroupFor(section: StoreSection): { id: string; label: string } {
  if (section.page === 15) return { id: "cold-market", label: "Cold Market" };
  if (section.group) return { id: slug(section.group), label: section.group };
  return { id: section.id, label: section.title };
}

function init() {
  const app = document.getElementById("app")!;
  app.className = "site";
  app.textContent = "";

  const search = el("input");
  search.placeholder = "Search gear or traits";
  search.setAttribute("aria-label", "Search gear or traits");
  app.appendChild(siteHeader("store", search));

  const main = el("main", "site-main store-main");
  main.id = "top";
  main.appendChild(el("h1", "page-title", STORE_INTRO.title));
  main.appendChild(el("p", "page-subtitle", STORE_INTRO.subtitle));

  // Sticky category bar + gold filter.
  const bar = el("div", "category-bar");
  const chips = el("nav", "category-chips");
  chips.setAttribute("aria-label", "Store categories");
  const seen = new Set<string>();
  for (const section of STORE_SECTIONS) {
    const g = navGroupFor(section);
    if (seen.has(g.id)) continue;
    seen.add(g.id);
    const a = el("a", "chip", g.label);
    a.href = `#${g.id}`;
    chips.appendChild(a);
  }
  bar.appendChild(chips);
  const goldLabel = el("label", "gold-filter");
  goldLabel.appendChild(document.createTextNode("Max gold "));
  const goldInput = el("input");
  goldInput.type = "number";
  goldInput.min = "0";
  goldInput.step = "5";
  goldInput.placeholder = "any";
  goldInput.inputMode = "numeric";
  goldLabel.appendChild(goldInput);
  bar.appendChild(goldLabel);
  main.appendChild(bar);
  // The chips wrap onto more lines on narrower screens; keep #link jumps clear of the bar.
  new ResizeObserver(() => main.style.setProperty("--bar-h", `${bar.offsetHeight}px`)).observe(bar);

  let currentGroup: string | null = null;
  let coldMarketShown = false;
  for (const section of STORE_SECTIONS) {
    // Headings for the groups that hold several tables.
    if (section.page === 15 && !coldMarketShown) {
      coldMarketShown = true;
      const intro = el("section", "store-group");
      intro.id = "cold-market";
      intro.appendChild(sectionHeading("h2", COLD_MARKET_INTRO.title, "cold-market", 15));
      intro.appendChild(el("p", "page-subtitle", COLD_MARKET_INTRO.subtitle));
      main.appendChild(intro);
    }
    if (section.group && section.group !== currentGroup) {
      currentGroup = section.group;
      const id = slug(section.group);
      const groupHead = el("div", "store-group");
      groupHead.id = id;
      groupHead.appendChild(sectionHeading(section.page === 15 ? "h3" : "h2", section.group, id, section.page));
      main.appendChild(groupHead);
    } else if (!section.group) {
      currentGroup = null;
    }

    const sec = el("section", "store-section");
    sec.id = section.id;
    const isSub = !!section.group;
    sec.appendChild(sectionHeading(isSub ? "h3" : "h2", section.title, section.id, isSub ? undefined : section.page));
    const table = renderTable(section);
    sec.appendChild(table.element);
    main.appendChild(sec);
    sectionEls.push({ section: sec, rows: table.rows, group: section.group, coldMarket: section.page === 15 });
  }
  main.appendChild(renderDaemonTraits());

  const empty = el("p", "empty-state", "Nothing matches those filters.");
  empty.hidden = true;
  main.appendChild(empty);
  app.appendChild(main);

  function applyFilters() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const maxGold = goldInput.value === "" ? Number.POSITIVE_INFINITY : Number(goldInput.value);
    let shown = 0;
    for (const { section, rows } of sectionEls) {
      let visible = 0;
      for (const row of rows) {
        const match = row.gold <= maxGold && words.every((w) => row.text.includes(w));
        row.tr.hidden = !match;
        if (match) visible += 1;
      }
      section.hidden = visible === 0;
      shown += visible;
    }
    // Group headings only stay up while one of their tables is showing.
    const visibleGroups = new Set(sectionEls.filter((s) => !s.section.hidden).map((s) => s.group && slug(s.group)));
    const coldMarketVisible = sectionEls.some((s) => s.coldMarket && !s.section.hidden);
    main.querySelectorAll<HTMLElement>(".store-group").forEach((head) => {
      head.hidden = head.id === "cold-market" ? !coldMarketVisible : !visibleGroups.has(head.id);
    });
    empty.hidden = shown > 0;
  }
  search.addEventListener("input", applyFilters);
  goldInput.addEventListener("input", applyFilters);

  scrollToHash();
}

init();
