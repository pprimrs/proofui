# ProofUI Audit (final project website)

A pastel, working version of the ProofUI Audit flow. It runs fully in the browser.

## Try it
- **Online:** open the GitHub Pages link for this repo (it forwards to `public/`).
- **On your computer:** open `public/index.html` in a browser, or run `node server.js` (Node.js 18+) and open http://localhost:3000. No `npm install` needed.

## The flow
1. **Your work** (`#/work`, the home page): upload HTML/CSS/JS files or a whole website folder, add context (product goal, brand keywords, theme color, audience), then **Run audit**. Every HTML page in a folder is checked.
2. **Result** (`#/result/:id`): summary tiles (Pass / Candidate fail / Needs review), 5 WCAG 2.2-informed criteria + 7 more checks, your decision and fix priority, Export JSON / Markdown. With no audits yet it shows "No audit results yet".
3. **Open studio → Before and after** (`#/compare/:id`): every failing issue is fixed automatically; side-by-side previews with numbered pins (before) and check marks (after), and a "What changed" list. Multi-page projects have a page picker.
4. **Open studio → Choose what to improve** (`#/improve/:id`): pick issues, set max rounds, add a note, and run the improvement to make a new version.
5. **History** (`#/history`): search, sort, explanation, open any past audit.
6. **Setting**: account info, password, and storage (export / import / delete).

## Notes
- Data is saved in your browser (localStorage). Export or import it from Setting.
- Results are heuristic "candidate" findings from HTML + CSS analysis. Scripts are not run, and previews run in a sandboxed iframe. A person should confirm every finding.
- Automatic fixes: text contrast, non-text contrast, target size, reflow (viewport + max-width), text spacing, interactive labels, readable font size, persistent field labels, form input semantics, page language. Placeholder links, heading order and missing landmarks are flagged for manual work.

## Files
- `index.html`: forwards GitHub Pages visitors to `public/`
- `server.js`: optional local server (also has `/api/fetch` for URL audits)
- `public/engine.js`: the audit and auto-fix engine (also usable in Node)
- `public/app.js`, `styles.css`, `index.html`, `sample.js`: the website
