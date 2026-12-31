# Issue One tester report

## Changes

- The seed contains zero runs, pull items and TBR items. Local storage uses `issue-one-tester:v1`.
- Primary navigation has Library, Pull, TBR and Search. Desktop Home and Stats remain available as tools. The mobile bar sits at the safe-area bottom.
- Retained the open-book mark, monochrome chrome, bucket artwork, halftone, banner and bell. Removed the old branding workaround and renamed status classes.
- Search filters local buckets and offers online lookup with a cover preview and explicit add. Quick add accepts a manual UPC.
- Photo import is available in Search and Library. Upload or capture a shelf, spine, cover or UPC photo. Vertical edge scores suggest split lines, which can be moved, added or removed. Crop the photo vertically or adjust each segment's crop and read it again.
- OCR uses browser TextDetector when available, otherwise lazily loads Tesseract.js 5 from jsDelivr. Vertical segments are rotated before reading. Candidates show parsed title, author, volume and confidence. Google Books, Open Library and UPCitemdb provide best-effort lookup. Candidate links open external searches.
- The queue supports editing, duplicate warnings, individual acceptance or rejection, destination selection and accepting high-confidence candidates. Only Add accepted writes to the catalog.
- Relative URLs, manifest scope and service worker scope support a Pages subpath. Offline shell cache is version 11.

## QA

- All JavaScript files passed Node syntax checks. Manifest JSON parsed.
- Browser preview at the Pages subpath loaded with an empty catalog and four primary navigation links. Added a manual candidate through the queue, reloaded to confirm persistence, then deleted the disposable entry. Search for Saga showed no local matches. Online lookup returned an Open Library match with a cover preview; the preview was canceled.
- `node tests/photo-import.mjs` passed synthetic five-column boundary detection and candidate parsing checks and generated `tests/shelf-spines.svg`.
- Text privacy searches across shipped workspace files, excluding Git metadata and both brief files, returned no matches for the requested personal terms or email/phone patterns. UI searches for the former branding returned no matches. Briefs are excluded in .gitignore.
- The browser did not verify real image OCR, camera capture, mobile viewport, installation, or offline operation. No end-to-end photo accuracy claim is made. Online lookup depends on network access and public service limits.

## Limits

Shelf splitting is a column-edge heuristic. Angled shelves, tightly packed similar spines, foil and vertical text can produce incorrect boundaries or readings. Adjust split lines and crops, edit candidates and confirm each result. Browser detection support varies. Tesseract needs network access on first use, including its language data. Offline users can enter candidates manually. Lookup results may describe a different edition, so verify the cover and title.

## Local test

From this folder, run `node preview.mjs` and open `http://127.0.0.1:8765/issue-one-tester/`. Stop the server with Ctrl+C. Use Search → Photo import to upload `tests/shelf-spines.svg` or a photo. Review split lines, read segments, edit and accept candidates, then select Add accepted. Reload and remove the test entries. Run `node tests/photo-import.mjs` for the deterministic checks.

## Publishing

Git is present only as the macOS command-line-tools launcher in this environment. `git --version` reports that developer tools are unavailable. The `gh` command was not found. No public repository or Pages deployment has been created. Both briefs are explicitly ignored. The commit attempt used an explicit file list and failed at git add because macOS could not locate developer tools. No commit was made. Authentication could not be checked without gh. The intended destination is `trebouncee/issue-one-tester` only.

## Home winner build

Home is now the default for missing or unknown hashes. Primary navigation contains Home, Library, Pull, TBR and Search. The header uses the existing book mark and a CSS wordmark.

Home derives Latest Read from completed issues ordered by completion date, with finished-run fallback. Next Issue uses the main-line selector, then active lanes, then TBR or Pull. Continue focuses the issue in the run drawer, and Mark read uses the existing persisted completion and undo flow. TBR and Continue Reading show real cover rails. Counts and the pull strip come from the current catalog and release dates.

An empty catalog shows a book mark, Add a comic, Import / Search and zero counts. No sample covers or records are seeded.

Changed `js/home.js`, `js/templates.js`, `js/app.js`, `js/auto-import.js`, `js/store.js`, `styles.css`, `index.html`, `sw.js`, `.gitignore` and this report. JavaScript import version references were updated to 13. The service worker uses cache v13. The Home brief and reference image are ignored.

All JavaScript passed syntax checks. In-memory rendering checks covered the blank state, five tabs, latest read, next issue and action identifiers. The existing photo-import unit checks also passed. Visual browser and device QA of this Home build remain outstanding. No commit or push was performed.

## Next-read recommendations (v16)

Finishing a run now suggests what to read next in the same character /
storyline / universe. Curated story paths in `js/data.js` order the follow-ups
(e.g. X-Men: Second Coming → Generation Hope → Uncanny X-Men Five Lights /
Quarantine → Schism → Regenesis → Wolverine and the X-Men / Uncanny X-Men
(2011) → Avengers: X-Sanction → Avengers vs. X-Men → All-New X-Men /
Uncanny Avengers), plus Messiah-era, Marvel-events, Batman, DC Crisis and
Miles Morales paths. Generic matching adds unread library runs sharing
character/creator/universe and canonical franchise entry points. Suggestions
already finished, on pull or on the TBR shelf are dropped; owned-but-unread
follow-ups show "Open in Library" instead of add buttons.

Surfaces: Home "Read next" section, Library (All / Finished lanes), the
finished run's drawer, and the completion toast names the first suggestion.
Each card has red Matte step markers, rationale, + Library / Pull / TBR
actions (prefilled quick-add, confirm before saving). Suggestions appear
native to Issue One: no source links or branding anywhere in the UI
(lookup/import sources work behind the scenes only). Blank seed unchanged: zero runs/pull/TBR, no suggestions.

Version references and service-worker cache bumped to 16 (8 suggestions shown so the path destination, e.g. Avengers vs. X-Men, is visible).
`node tests/next-reads.mjs` covers Second Coming → Generation Hope → AvX
ordering, owned/pull dedupe, generic matching and the blank state.
