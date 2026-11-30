# CLAUDE.md — ProofUI Audit

> Final-project website: a pastel accessibility-audit studio that runs locally.
> Use this file to continue the project in a new conversation.

---

## Project Overview

**Name:** ProofUI Audit
**What it does:** Audits an HTML/CSS page against 12 WCAG 2.2-informed heuristic checks, lets a person confirm each finding, auto-fixes what it can, and compares Before / After versions.
**Stack:** Plain HTML + CSS + vanilla JS (ES5 style), Node.js ≥ 18 static server. **Zero dependencies** — no `npm install`, no build step.
**Data:** Saved in the browser's `localStorage` (key `proofui.v1`). Export / import from the Setting page.

---

## Run

```bash
node server.js            # http://localhost:3000
PORT=4000 node server.js  # another port
```

Opening `public/index.html` directly works too, but only the **Local fixture** mode (no URL fetching).

---

## Files

| File | Lines | Role |
|---|---|---|
| `server.js` | ~55 | Static server for `public/` + `GET /api/fetch?url=` (fetches a page and up to 6 stylesheets, 12 s timeout, 2.5 MB cap) |
| `public/index.html` | 18 | Shell: `#app`, `#toast`, `#busy`; loads engine → sample → app |
| `public/engine.js` | ~660 | `ProofEngine`: HTML parser, CSS parser/cascade, color math, 12 checks, auto-fix. UMD — works in browser and Node |
| `public/app.js` | ~370 | SPA: hash router, pages, store, event delegation |
| `public/sample.js` | 38 | `PROOF_SAMPLE`: demo "Submit your assignment" page with built-in problems |
| `public/styles.css` | ~107 | Pastel theme (+ `body.calm` mode) |
| `README.md` | — | User-facing guide |

---

## Engine API (`public/engine.js`)

```js
const E = require('./public/engine.js');   // or window.ProofEngine
E.audit(html, { extraCss })                 // → { checks[], summary, meta }
E.improve(html, checkIds, { extraCss })     // → { html, changes[], after }
E.META, E.parse, E.parseColor, E.ratio
```

- `summary` = `{ pass, candidateFail, needsReview, total, findings, metrics: { density, fixCoverage } }`
  - **density** = findings per 100 elements
  - **fixCoverage** = % of findings with an auto-patch
- Each check returns `status`: `pass` | `candidateFail` | `needsReview`, plus `items` (capped at 200). Items with a `patch` are auto-fixable.
- `improve()` applies patches as `data-pui="n"` attributes + one `<style id="proofui-fixes">` block (all `!important`), added attributes, inserted labels, and a viewport meta. Then it re-audits.

### The 12 checks (`META`)

| id | Name | WCAG | Type | Priority | Core | Auto-fix |
|---|---|---|---|---|---|---|
| text-contrast | Text contrast | 1.4.3 | UI | P0 | ✓ | ✓ |
| non-text-contrast | Non-text contrast | 1.4.11 | UI | P1 | ✓ | ✓ |
| target-size | Target size | 2.5.8 | UX | P1 | ✓ | ✓ |
| reflow | Reflow | 1.4.10 | UX | P0 | ✓ | ✓ |
| text-spacing | Text spacing | 1.4.12 | UI | P2 | ✓ | ✓ |
| interactive-labels | Interactive labels | 4.1.2 | UX | P0 | | ✓ |
| valid-links | Valid links & actions | 2.4.4 | UX | P1 | | manual |
| font-size | Readable font size | 1.4.4 (practice) | UI | P2 | | ✓ |
| field-labels | Persistent field labels | 3.3.2 | UX | P2 | | ✓ |
| heading-order | Heading hierarchy | 1.3.1 | UX | P2 | | manual |
| landmarks | Semantic landmarks & language | 1.3.1 / 3.1.1 | UX | P2 | | lang only |
| form-semantics | Form input semantics | 1.3.5 | UX | P2 | | ✓ |

"Core" = the 5 headline criteria on the Result page; the other 7 are "more checks".

---

## App Routes (`public/app.js`)

| Hash | Page |
|---|---|
| `#/new` (or `#/`) | New audit — Public URL or Local fixture (paste / upload / sample) |
| `#/work` | All audits as cards |
| `#/result/:id` | Check results, pilot metrics, decision + fix priority per check, Export JSON / Markdown |
| `#/improve/:id` | Choose issues to fix (fails pre-selected; "needs review" needs "Confirm for fix") |
| `#/compare/:id/:version` | Before / After side by side, UI vs UX counts, "What changed" |
| `#/studio/:id/:version` | Code editor + live preview (Mobile / Tablet / Desktop), re-run checks, save new version |
| `#/history`, `#/setting`, `#/about/...` | History, settings (name, calm mode, import/export), Service / Feature / FAQ / Contact |

- **Decisions:** Confirmed · False positive · Needs review · Accepted risk
- **Fix priority:** High · Medium · Low
- Issues marked *False positive* or *Accepted risk* cannot be picked for fixing.
- Settings defaults: `{ side: false, viewport: 390, name: 'Prim', calm: false }`.
- Previews render in `<iframe sandbox="">` (no scripts); URL audits inject `<base href>` so relative assets load.

---

## Conventions & Cautions

1. **Keep it zero-dependency.** No npm packages, no bundler, no framework.
2. **Engine must stay UMD** so it runs in both browser and Node (handy for quick tests: `node -e "const E=require('./public/engine.js'); console.log(E.audit(require('./public/sample.js')).summary)"`).
3. **Results are heuristics** ("candidate" findings) from static HTML + CSS — no JS execution, no real layout. A person confirms every finding; wording in the UI should reflect that.
4. The CSS matcher ignores selectors with pseudo-classes, `*`, `+`, `~`; `@media` blocks are skipped (only noted).
5. `server.js` blocks path traversal (`file.startsWith(PUB)`) and only allows `http(s)` URLs — keep those guards.
6. Style: ES5 (`var`, `function`), small helpers `$`, `$$`, `esc()` — always `esc()` user content before inserting into HTML.
