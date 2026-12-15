# Void Born Tools: Owlbear Rodeo extension

A character sheet, dice roller and set of roll tables for the **Void Born**
(Departmento Colonia) tabletop RPG, built as an
[Owlbear Rodeo](https://www.owlbear.rodeo/) extension.

Current version: **v1.6**

## Version history

The About tab lists feature releases only. This list has every release.

- **v1.6**: New Character Creation page (`/create`): rulebook pages 4 to 10,
  word for word, with a Roll button on every table. "Roll a full colonist"
  rolls every table and saves a sheet file to import on the Sheet tab, or
  opens it in the Editor. Two ability names now match the rulebook (Pulpit
  Smash, Sausage Maker); sheets saved with the old names keep their text.
- **v1.5**: Every player gets a second sheet slot (buttons 1 and 2 above the
  Sheet tab) for a second character. Slot 2 is stored in D1 like the
  Arbitrator's slots, so it doesn't use room space. Disease flips are per
  character: each slot flips on its own, and the Session panel lists every
  character. The Roster shows both of a player's characters and marks the
  one they're playing.
- **v1.4.1**: "Spend Luck (+1 die)" for attribute tests now sits below the
  stat boxes, so the stats fill the whole row. Corruption "Ill Fortuned" and
  "Warp Patron" now use Luck token wording instead of Luck Coins.
- **v1.4**: Roll notifications come from a background page, so every player
  sees every roll even with the popover closed. The Log moved out of room
  metadata into D1 (`/api/log`); it keeps the last 100 rolls, and an old room
  log moves over on first load. Added "Spend Luck (+1 die)" on attribute
  tests and ATK rolls ("Spend Chaos" on the Arbitrator's NPC sheets), one-tap Critical Hit / Critical Fail / Injury table
  rolls after a roll that calls for them, and catalog prices with a Buy
  button. Fixes: the pop-out now redraws after saves and remote changes,
  Laser Sight no longer counts twice, token flips and burns always use the
  right token type, attack logs show critical fails and rerolls, unlinked
  weapons clear from wargear, and a blank-sheet check that missed edited
  defaults.
- **v1.3**: Added Sessions. The Arbitrator rolls Recent Outbreak and Weather;
  each player flips to see if they catch the disease (-1 to a stat for the
  session). The Arbitrator can flip for absent players, cure and end the
  session.
- **v1.2**: Added the Rules and Store pages on void-born.com, and a d2 in the
  Dice Roller. The catalogs now come from the Store data, which fixed a few
  wrong entries.
- **v1.1.2**: Fixed the pop-out losing your place while typing, edits lost
  when switching Arbitrator slots, TGH bonuses missing from TGH rolls, and
  DMG formulas with spaces. The feedback form now caps field lengths and
  rate-limits submissions.
- **v1.1.1**: Fixed rolls and saves failing once a room hit Owlbear's ~16kB
  storage cap (#13, #14). Arbitrator slots moved to D1 and player sheets are
  stored compactly. Fixed clipped text in sheet boxes (#15).
- **v1.1**: Added Inventory, equippable wargear with effects, automatic SAV,
  the Scatter Direction wheel and 4 Arbitrator sheet slots.
- **v1.0.5**: Loading a sheet now keeps whichever copy is newer, Owlbear's or
  the local backup. Local backups are per player. Added a warning when room
  storage gets close to full.
- **v1.0.4**: Tidied the Charge tool and the Luck & Chaos buttons.
- **v1.0.3**: Moved sheets from player metadata (which didn't reliably
  survive a reload) to room metadata.
- **v1.0.2**: An old snapshot can no longer overwrite a newer edit.
- **v1.0.1**: Saves retry and report failures. Added the local backup and
  the full Luck & Chaos rules text.
- **v1.0**: Added the Luck & Chaos token pool. Renamed GM to Arbitrator.
  Fixed JSON import and export.
- **v0.1 to v0.9**: The sheet, rolls, Log, Tables, Pop Out, catalogs, JPEG
  export, Roster, About tab, Dice Roller and Charge button.

## Features

- **Sheet tab**: attributes, weapons, abilities, wargear, inventory,
  background, injuries, bonds and gold, with Edit and Lock modes. Click an
  attribute box or a weapon's Roll button to roll a D10. A 1 is a Critical
  Hit and a 0 is a Critical Fail. DMG fields take formulas such as `STR+2`.
  Each weapon has optional Effects (ATK/HIT/DMG bonuses, extra DMG dice per
  hit).
- **Luck and Chaos on rolls**: tick "Spend Luck (+1 die)" before an attribute
  test or an ATK. It flips one Luck token to Chaos and adds a die. On the
  Arbitrator's NPC sheets the box is "Spend Chaos (+1 die)" and flips Chaos to
  Luck. The box is greyed out when no token of that type is left, and the
  extra die is only added once the flip has gone through (the pop-out waits
  for the main window to confirm it).
- **Follow-up rolls**: after an ATK with critical hits or fails, buttons
  appear under the weapon to roll the matching table, once per critical. A
  failed TGH test offers the Injury Table.
- **Tables tab**: Critical Hit, Critical Fail, Injury, Vehicle Damage,
  Hallucinations, Perils of the Warp and Corruption tables, the Charge
  calculator, the Luck & Chaos token pool (8 shared tokens, with Burn and
  Grant) and a Dice Roller (d2 to d100).
- **Sheet slots**: each player has 2 slots (a second character), the
  Arbitrator 4 (NPCs). Buttons above the Sheet tab switch between them; the
  open slot is remembered (`…/activeSlot/<playerId>`, `…/gmActiveSlot/<id>`).
- **Sessions**: the Arbitrator's Session panel rolls Recent Outbreak (D100)
  and Weather (D10 for the season) from page 10 of the rulebook. Each
  character flips a coin (a player with two characters flips once per slot);
  heads gives -1 to one stat for that character for the session. The sheet
  itself never changes: the session (`…/session`) and each flip
  (`…/disease/<sheet storage id>`: the player id for slot 1,
  `<playerId>::slot2` for slot 2) live in room metadata and every client applies
  them as a temporary modifier (`setConditionModifiers` in `combat.ts`).
  The Arbitrator's NPC slots never catch it.
- **Log tab**: every roll in the room, newest last. The Arbitrator can clear
  it.
- **Notifications**: `background.html` loads for every player while the
  extension is enabled and shows each roll as an Owlbear notification.
- **Roster tab** (Arbitrator only): a read-only view of the party. A player
  with two characters gets a row for each, and "Playing" marks the open one.
- **Catalogs**: "Add From Catalog" for weapons, wargear and abilities.
  Weapons and wargear show their price. Add is free; Buy also takes the gold,
  and is disabled if you can't afford it. Some abilities (Scalpel, Wary,
  Master Crafted, Trained, Blast Away) apply their bonus automatically.
- **Pop Out**: opens the sheet in its own window. The Owlbear SDK only runs in
  the embedded iframe, so the pop-out relays actions back to it with
  `postMessage`.
- **JPEG and JSON export, JSON import**: back up, share or move a sheet.
- **Standalone editor** (`/editor.html`): edit an exported JSON sheet outside
  Owlbear.
- **Character Creation page** (`/create`): the rulebook's pages 4 to 10, word
  for word, with search and a Roll button on every table. The Recent Outbreak
  and Weather tables stay on `/rules`. "Roll a full colonist" rolls Species,
  Defining Trait, Background, Old Injury, Role and Ability, Name, Bonds and
  Trinket, and builds a sheet (`src/colonist.ts`): Download JSON (import it on
  the Sheet tab), or Open in Editor (handed to `/editor` through
  localStorage, `src/editorHandoff.ts`). A Background in the +Ability column
  is a Role name, and gives an Ability rolled on that Role's table.
- **Rules and Store pages** (`/rules`, `/store`): the rulebook's pages 10 and
  12 to 19, word for word, with search. The PDF's Luck Coins box is replaced
  by the Luck & Chaos token rules. The Store can be sorted and filtered by
  gold. Both pages are public but unlisted (`noindex`).
- **Feedback button**: files a GitHub issue through the Worker (`/api/*`).

### Where data lives

Player sheets (slot 1), the Luck & Chaos pool and the session record are in
room metadata, which has a 16kB cap for everything combined. Sheets are
stored compactly (`sheetCodec.ts`) to fit. The Arbitrator's four slots and
each player's slot 2 (`/api/gm-sheet`), and the Log (`/api/log`), are in a
Cloudflare D1 database behind the Worker, keyed by room, so they don't count
toward the cap. Slot 2 has no room-metadata change event, so after each save
the player's popover broadcasts the sheet id (`…/sheet-saved`) and the
Arbitrator's Roster fetches it.
`obr.ts` still checks the old player-metadata and room-log locations once and
moves anything it finds.

## Local development

```bash
npm install
npm run dev
```

This opens a normal dev server, but the app checks `OBR.isAvailable` and will show
a placeholder outside of Owlbear Rodeo, see below to test inside a real room.

To test inside Owlbear Rodeo while developing, run `npm run dev`, then in Owlbear
Rodeo add a custom extension pointing at your local dev server's manifest, e.g.
`http://localhost:5173/manifest.json` (see [Owlbear's extension docs](https://docs.owlbear.rodeo/extensions/getting-started)).

## Building

```bash
npm run build
```

Outputs a static site to `dist/`.

## Deploying

This project deploys to **Cloudflare Workers** (static assets), connected
directly to this GitHub repo, every push to `main` triggers an automatic
build and deploy. There is no GitHub Actions workflow.

Config lives in `wrangler.jsonc` at the project root:

```jsonc
{
  "name": "voidborntools",
  "compatibility_date": "2026-08-01",
  "main": "src/api-worker.ts",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "voidborn", "database_id": "<id>" }
  ]
}
```

The D1 database (slot sheets and the Log) is created once with
`npx wrangler d1 create voidborn`; paste the id it prints into
`wrangler.jsonc`. The Worker creates its tables on first use.

Build command: `npm run build`
Deploy command: `npx wrangler deploy`

The site is served from a custom domain, **void-born.com**, added under the
Worker's Domains & Routes settings (this avoids `*.workers.dev`, which some
corporate networks block by category). A `public/_headers` file sets
`Access-Control-Allow-Origin: *` so Owlbear Rodeo can fetch the manifest
cross-origin without a CORS error.

## Adding the extension to Owlbear Rodeo

In Owlbear Rodeo, go to the extensions menu and add a custom extension using:

```
https://void-born.com/manifest.json
```

## Project structure

```
public/
  manifest.json        # Extension manifest (action, background page)
  icon.svg              # Action bar icon
  icons/                 # Luck/Chaos token artwork (Aquila, Chaos Star)
  fonts/                  # Self-hosted Special Elite (Apache 2.0) with its license
  _headers               # CORS headers for cross-origin manifest fetch;
                         # noindex for /create, /rules and /store
wrangler.jsonc          # Cloudflare Workers static assets config
index.html              # Popover entry point (loaded in the OBR iframe)
background.html         # Background page entry point
editor.html             # Standalone offline sheet editor entry point
feedback.html           # Standalone feedback form entry point
create.html             # /create character creation page entry point
rules.html              # /rules reference page entry point
store.html              # /store reference page entry point
src/
  main.ts                # App bootstrap, tab routing, OBR <-> popout bridge
  background.ts          # Background page: roll notifications for everyone
  notify.ts              # Roll notification text
  editor.ts               # Standalone offline sheet editor
  editorHandoff.ts        # Passes a rolled colonist from /create to the editor
  colonist.ts             # Rolls a full colonist from the creation tables
  feedback.ts              # Standalone feedback form -> GitHub Issues
  api-worker.ts             # Cloudflare Worker: feedback-to-GitHub-Issues API,
                             # Arbitrator slot sheets and the roll Log (D1)
  gmStore.ts                 # Client for the Worker's slot-sheet API (Arbitrator slots, player slot 2)
  sheetCodec.ts              # Compact sheet encoding for room metadata
  types.ts                  # CharacterSheet / RollLogEntry / TokenPool types
  dice.ts                    # Dice rolling + table lookup + log-entry builders
  session.ts                 # Session rolls, coin flip, disease -> stat modifier
  combat.ts                   # ATK/HIT/DMG resolution, weapon bonus math
  obr.ts                       # OBR SDK wrapper (room metadata, broadcast, Log API)
  export.ts                     # JPEG sheet export (html2canvas)
  jsonio.ts                      # JSON sheet export/import
  data/
    store.ts                # Buy Gear tables (rulebook pp. 12-15), verbatim; the
                             # single source for item stats and prices
    rules.ts                 # Rules text (pp. 10, 16-19), verbatim
    creation.ts              # Character creation tables and text (pp. 4-10), verbatim
    town.ts                  # Recent Outbreak + Weather tables (p. 10), verbatim
    tables.ts               # Critical Hit/Fail, Injury, Vehicle Damage,
                             # Hallucinations, Perils of the Warp, Corruption tables
                             # (short text for the app, full PDF text for /rules)
    weapons.ts               # Weapon catalog (derived from store.ts)
    wargear.ts                # Wargear catalog (derived from store.ts)
    abilities.ts               # Abilities catalog
  ui/
    sheet.ts                    # Sheet tab
    tables.ts                    # Tables tab (Charge, Luck & Chaos, dice roller)
    tokens.ts                     # Luck & Chaos token pool panel
    log.ts                          # Log tab
    roster.ts                        # Roster tab (Arbitrator only)
    about.ts                          # About tab (usage guide, changelog, feedback)
    result.ts                          # Roll-result pop-up card
    session.ts                          # Session card (players) + Session panel (Arbitrator)
  site/
    shared.ts             # Header, inline markup, local table roller for the pages
    createPage.ts          # /create page (and the colonist roller UI)
    rulesPage.ts           # /rules page
    storePage.ts            # /store page
    site.css                 # Page layout (builds on style.css)
  style.css
```

## Notes and known limitations

- The UI doesn't let the Arbitrator edit other players' sheets. That's an
  app choice: any client could write any sheet key in room metadata, but the
  app only writes your own.
- The rulebook's Corruption table skips roll `10` (`00-09`, then `11-13`). The
  app counts it as Psychic Awakening (`src/data/tables.ts`). The /rules page
  prints `00-09` with a footnote.
- Two Role abilities keep this group's wording on /create and in the app:
  Haggler says Arbitrator (the rulebook says GM), and Machine Spirit says
  "You may use" (the rulebook says "You make use").
- The Injury Table prints Warp Tainted as `55-54`. The app and /rules use
  `54-55`.
