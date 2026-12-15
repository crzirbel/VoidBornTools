// Shared pieces of the reference pages (/create, /rules and /store). These are
// plain web pages on void-born.com, outside Owlbear: nothing here imports the
// Owlbear SDK, and rolls made on them stay on the page (they never reach the
// shared Log).

import "../style.css";
import "./site.css";
import type { RollTable, TableEntry } from "../data/tables";
import { lookup } from "../data/tables";
import { rollD10, rollD100 } from "../dice";

export type SitePage = "create" | "rules" | "store";

/** Element helper: el("p", "class", "text") */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** "Two-Handed Melee" -> "two-handed-melee" (used for section anchors). */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/…/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Renders the rules text markup: **bold** and "\n" line breaks. Built from
 * text nodes (never innerHTML), so the data can't inject markup.
 */
export function inline(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  text.split("\n").forEach((line, i) => {
    if (i > 0) frag.appendChild(document.createElement("br"));
    line.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
      if (!part) return;
      if (part.startsWith("**") && part.endsWith("**")) {
        frag.appendChild(el("strong", undefined, part.slice(2, -2)));
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    });
  });
  return frag;
}

/** Page header: site name, links to the pages, and an optional search box. */
export function siteHeader(active: SitePage, search?: HTMLInputElement): HTMLElement {
  const header = el("header", "site-header");
  const brand = el("a", "site-brand", "Void Born");
  brand.href = active === "rules" ? "#top" : "rules";
  header.appendChild(brand);

  const nav = el("nav", "site-nav");
  for (const [page, label] of [
    ["create", "Create"],
    ["rules", "Rules"],
    ["store", "Store"],
  ] as const) {
    const link = el("a", page === active ? "active" : "", label);
    link.href = page;
    if (page === active) link.setAttribute("aria-current", "page");
    nav.appendChild(link);
  }
  header.appendChild(nav);

  if (search) {
    search.type = "search";
    search.className = "site-search";
    header.appendChild(search);
  }

  // The header's height changes with screen width (the search box wraps on
  // phones). Publish it as --header-h so the sticky bars below it, and the
  // spot a #link scrolls to, sit just under it instead of behind it.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
  }).observe(header);
  return header;
}

/** "Rulebook p. 16" tag shown beside each section heading. */
export function pageTag(page: number): HTMLElement {
  return el("span", "page-tag", `Rulebook p. ${page}`);
}

/** Section heading with a copyable anchor link. */
export function sectionHeading(tag: "h2" | "h3", title: string, id: string, page?: number): HTMLElement {
  const head = el("div", "section-head");
  const h = el(tag);
  h.textContent = title;
  const anchor = el("a", "anchor", "#");
  anchor.href = `#${id}`;
  anchor.title = "Link to this section";
  anchor.setAttribute("aria-label", `Link to ${title}`);
  h.appendChild(anchor);
  head.appendChild(h);
  if (page !== undefined) head.appendChild(pageTag(page));
  return head;
}

function formatRange(table: RollTable, entry: TableEntry): string {
  if (entry.printedRange) return entry.printedRange;
  const pad = (n: number) => (table.die === "D100" ? String(n).padStart(2, "0") : String(n));
  const [a, b] = entry.range;
  return a === b ? pad(a) : `${pad(a)}-${pad(b)}`;
}

/** A local Roll button for a table: rolls the table's die and highlights the matching row. */
export function rollButton(
  die: "D10" | "D100",
  rowFor: (roll: number) => HTMLElement | undefined,
  describe: (roll: number) => string
): HTMLElement {
  const wrap = el("div", "roll-control");
  const btn = el("button", "btn secondary small", `Roll ${die}`);
  btn.type = "button";
  const out = el("span", "roll-result");
  out.setAttribute("aria-live", "polite");
  let lastRow: HTMLElement | undefined;
  btn.addEventListener("click", () => {
    const roll = die === "D100" ? rollD100() : rollD10();
    lastRow?.classList.remove("rolled");
    lastRow = rowFor(roll);
    lastRow?.classList.add("rolled");
    lastRow?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    out.textContent = describe(roll);
  });
  wrap.appendChild(btn);
  wrap.appendChild(out);
  return wrap;
}

/** A roll table (tables.ts) rendered with the PDF's full wording. */
export function rollTable(table: RollTable, footnotes: string[] = []): HTMLElement {
  const wrap = el("div", "roll-table");
  const rows = new Map<TableEntry, HTMLElement>();
  const tbl = el("table", "data-table");
  const body = el("tbody");
  for (const entry of table.entries) {
    const tr = el("tr");
    tr.appendChild(el("td", "range", formatRange(table, entry)));
    const td = el("td");
    td.appendChild(el("strong", undefined, entry.fullName));
    td.appendChild(document.createTextNode(" "));
    td.appendChild(inline(entry.full));
    tr.appendChild(td);
    body.appendChild(tr);
    rows.set(entry, tr);
  }
  tbl.appendChild(body);
  wrap.appendChild(
    rollButton(
      table.die,
      (roll) => rows.get(lookup(table, roll)),
      (roll) => {
        const entry = lookup(table, roll);
        const shown = table.die === "D100" ? String(roll).padStart(2, "0") : String(roll);
        return `${shown}: ${entry.fullName.replace(/[:.]$/, "")}`;
      }
    )
  );
  wrap.appendChild(tbl);
  for (const note of footnotes) wrap.appendChild(el("p", "footnote", note));
  return wrap;
}

/** Scrolls to the URL's #section once the page is built (the browser can't, since content is rendered by script). */
export function scrollToHash(): void {
  if (!location.hash) return;
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  target?.scrollIntoView();
}
