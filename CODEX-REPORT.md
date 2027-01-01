# v17 scan and import

## Changes and cause

Native BarcodeDetector was the only barcode path. Capture did not decode UPCs and the scanner lacked manual entry. Photo OCR depended on TextDetector, lookup used one catalog, and manual imports did not look up candidates automatically.

Added lazy ZXing decoding for live frames and still photos, Tesseract OCR fallback, manual scanner lookup, progress and retry messages, barcode normalization and local publisher/add-on interpretation. Scanner and import share lookup and prefill. Quick add and import queue expose issue, variant, publisher/date and other available details. Updated cache and module references to v17. Storage remains issue-one-tester:v1.

## Catalog checks

Live curl checks used Marvel 75960609134800311 (Uncanny X-Men), DC 76194136888700311 (Man-Bat), and Watchmen ISBN 9781401245252. The base UPC is sent to catalogs and the add-on is interpreted locally.

- UPCitemdb returned a title and Marvel Comics for 759606091348, no item for 761941368887, and HTTP 429 for the ISBN. Its Marvel title text may be inaccurate, so review it.
- Open Library returned 404 for both comic UPCs and Watchmen, DC Comics and a cover for the ISBN.
- Google Books returned 429 for all three. It remains a best-effort fallback.
- Internet Archive returned no comic hits and an unrelated pallet record for the ISBN. It was removed from active lookup.

## Verification

Node syntax checks and photo-import, next-reads and scan-import tests passed. The generated tests/upc-759606091348.png decoded in the browser and populated the import queue with the UPC and Marvel. The browser lookup did not return a title for that UPC during QA. Manual scanner lookup of 9781401245252 populated Watchmen and DC Comics. A disposable QA entry was added and undone, then reload showed 0 Library / 0 Pull / 0 TBR. Navigation had no Vision tab.

Screenshots are qa-v17/blank.png and qa-v17/autofill.png.

Publication: local commit created. Push to trebouncee/issue-one-tester main failed because Git could not read a GitHub username. The gh command is unavailable. No deployment was triggered by this attempt.

## Caveats

Real phone camera and iOS Safari were not tested. Camera permission and network access are needed for the camera and lazy decoder/OCR downloads respectively. Catalog rate limits, CORS and incomplete metadata can prevent matches. Barcode add-ons are not always detected by cameras or native detectors. Verify all inferred fields before saving.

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

## v18 receipt import

Added plain-text receipt parsing, editable price and quantity, duplicate suppression and confirmation before adding. See COEX-REPORT.md for parser results and backend gaps. Version and cache references updated to v18.

### Publication and upload staging

HTTPS push failed because Git could not read a GitHub username. The existing repository has no configured remote name. SSH keys and credential stores were not inspected. The upload-staging folder contains only the following changed files from v17 and v18.

- `CODEX-REPORT.md`
- `COEX-REPORT.md`
- `index.html`
- `js/app.js`
- `js/auto-import.js`
- `js/decode.js`
- `js/home.js`
- `js/lookup.js`
- `js/receipt.js`
- `js/scanner.js`
- `js/store.js`
- `js/templates.js`
- `qa-v17/autofill.png`
- `qa-v17/blank.png`
- `qa-v18/blank.png`
- `qa-v18/receipt.png`
- `sw.js`
- `tests/live-lookups.mjs`
- `tests/receipt.mjs`
- `tests/scan-import.mjs`
- `tests/upc-759606091348.png`

## v19

Replaced the square logo with a clipped transparent SVG book mark. Increased segmentation sensitivity and cap, added contrast and two-direction OCR, similarity filtering, raw readings and completeness indicators. Metadata remains limited to fields returned by catalogs. Existing scanner manual entry remains available.

Exact shelf photos were processed for segmentation using tests/shelf-metrics.py and 1800px BMP exports. Browser OCR and per-title correct/partial/wrong/missed counts remain unverified. No v19 browser screenshots were captured.

## Brain assessment

Start with a hosted vision model and comics catalog retrieval, followed by human confirmation. A local Ollama vision prototype can test workflows but depends on model size, hardware and recognition quality. Fine-tune later with labeled examples. Training from scratch is impractical here. Forwarded email intake, account access, retention controls, catalog credentials and ongoing model/catalog costs require a backend. These are not implemented.

## v20

The uploaded SVG logo depended on an external asset path. The book mark is now a cropped, transparent PNG embedded in the JavaScript logo constant. The local browser rendered sidebar and Home marks. Console warnings/errors were empty in the checked preview. The boot image also uses the PNG asset.

Manual ISBN Add automatically looked up 9781401245252 and populated Watchmen and DC Comics. The scanner modal exposed Enter UPC or ISBN and Look up UPC. Completeness and missing fields appeared in the queue.

Both exact shelf photos were uploaded in the local browser. Shelf one showed 27 segments. Shelf two showed 27 segments at the observed snapshot. Neither OCR pass was run to completion, so correct/partial/wrong candidate counts are unverified. The existing Watchmen candidate remained in the queue and is unrelated to the shelf photos. Screenshots are in qa-v20/. No entries were saved. The local Home remained 0/0/0.

The segmentation and OCR changes remain heuristic. Live deployment was not attempted. Personal files were untouched.

## v21 UPC and single-cover tester

- Photo import defaults to Cover, followed by UPC, Single spine and Bulk spines (experimental). Receipt paste remains available. One cover or UPC at a time is recommended.
- Cover uploads and captures decode a barcode first, then read the whole cover and a grayscale, high-contrast top-third crop if no barcode is found. Text parsing filters common publisher and price lines and attempts to retain subtitles, volume, issue and credits.
- Open Library and Google Books title searches use multiple query variants and similarity scoring. Results below 60% retain the OCR title without catalog enrichment. A cover without readable identifying text stays untitled for manual entry or UPC scanning.
- UPC add-ons retain the locally interpreted issue, cover and printing. UPCitemdb titles are cleaned. Secondary title lookup fills missing details only with at least 85% title similarity. An unmatched DC code retains DC, issue 3, Cover A, first printing and the code, with no invented title.
- ISBN lookup combines Open Library edition and author records with Google Books. Successful code lookups are cached locally for 30 days. HTTP 429 gets one delayed retry.
- The editable confirmation queue includes title, creator, series, issue, publisher, variant, release date, price, quantity, volume, code and destination. It shows preview, completeness, missing fields and duplicate warnings. Only explicitly accepted candidates are added.
- Storage remains `issue-one-tester:v1`, with a blank 0 Library / 0 Pull / 0 TBR seed. No Vision tab, paid API, key or personal-copy changes.

### Source limits

UPCitemdb's free trial is rate-limited and its titles can contain retail noise or conflicting issue numbers. Google Books can return 429 without a key. Open Library is stronger for ISBNs and collected editions; single-issue UPCs are often absent. Title matches can refer to another edition. OCR reads visible text, not artwork, and may miss stylized mastheads. Virgin variants without identifying text or a barcode cannot be identified reliably without a vision model or backend. Review all suggested fields. OCR and barcode fallback libraries may require a network download.

### Verification and publication

Node syntax checks for all project JavaScript and the service worker passed. Offline fixture tests passed for `upc-cover`, `scan-import`, `photo-import`, `receipt` and `next-reads`. Fixtures cover the three supplied codes, title cleaning, cover text, no-match, source merging, retry/cache and blank seed. No live catalog, real camera or browser OCR accuracy was verified in this run.

The changed files are staged under `upload-staging/v21/`. Existing staging material was preserved. No push or deployment was performed. The tester is ready for browser QA with the supplied cover images and manual codes.

### Changed files

- `.gitignore`
- `index.html`
- `sw.js`
- `js/app.js`
- `js/auto-import.js`
- `js/cover-catalog.js`
- `js/decode.js`
- `js/home.js`
- `js/lookup.js`
- `js/scanner.js`
- `js/store.js`
- `js/templates.js`
- `js/title-match.js`
- `tests/scan-import.mjs`
- `tests/upc-cover.mjs`
- `CODEX-REPORT.md`

## v22 QA fixes

The following observations come from Vision's v21 browser QA. The v22 column describes the implemented behavior and fixture coverage. Real cover identification still needs browser QA.

| Case | v21 filled | v21 missing or incorrect | v22 behavior |
| --- | --- | --- | --- |
| Blank home | 0 Library / 0 Pull / 0 TBR | None | Seed unchanged, tested |
| Watchmen ISBN | Title, DC Comics, cover, 2014 | Author, series, volume, price, issue | Resolve edition/work author keys and merge Google authors. Other fields remain missing unless sourced |
| Marvel UPC | Issue 3, Marvel, Cover A, 1st | Title and other catalog fields | Preserve local fields, distinguish 429 from no match |
| DC UPC | Issue 3, DC, Cover A, 1st | Title and other catalog fields | Preserve local fields, leave title blank without a match |
| Vixen cover | Garbage OCR | Title, volume, creators | Reject noise, prioritize masthead, retain volume and credit lines |
| Absolute Wonder Woman cover | Garbage OCR | Barcode or title, issue, creators | Try rotated and cropped barcode passes before OCR |
| Batman cover | Creator text in title | Masthead, subtitle, creators | Separate creator-like lines and prioritize uppercase masthead |
| Virgin Static cover | Garbage OCR | Identifying text | Blank title with manual/UPC instructions; no lookup when OCR is rejected |

Cover OCR uses Tesseract sparse and block passes on the full cover, an enlarged top half and an inverted threshold variant. OCR lines are deduplicated and scored for letters, vowel ratio, word length and symbols. Creator recognition and masthead selection remain heuristic. Barcode decoding tries rotations and bottom crops with ZXing TRY_HARDER where supported. The preview is capped at 45vh.

Open Library is tried first for title search. Google Books is tried when Open Library has no confident result. Successful title matches are cached for 30 days. A rate-limited result is reported only when all attempted sources return 429. UPCitemdb retries once after 800ms. ISBN results merge author names from actual source responses.

### Verification

All JavaScript and service worker syntax checks passed. Node suites `qa-v22`, `upc-cover`, `scan-import`, `photo-import`, `receipt` and `next-reads` passed. Tests use offline fixtures, including rejected OCR with zero requests, creator separation, ISBN author merge, source order and retry/status handling. Live OCR, barcode recovery and catalog availability were not verified in this run.

Free source limits still apply. OCR can miss stylized text or mistake artwork for letters. A virgin cover without identifying text or a barcode needs manual entry. Catalogs can omit creators and single issues. No paid services or keys were added.

### Changed files and publication

Staged locally in `upload-staging/v22/`. No push or deployment performed. Earlier staging and QA files were preserved.

- `.gitignore`
- `index.html`
- `styles.css`
- `sw.js`
- `js/app.js`
- `js/auto-import.js`
- `js/cover-catalog.js`
- `js/decode.js`
- `js/home.js`
- `js/lookup.js`
- `js/scanner.js`
- `js/store.js`
- `js/templates.js`
- `tests/qa-v22.mjs`
- `CODEX-REPORT.md`

## v23 onboarding / empty-state clarity

Blank-state copy now states the product plainly: track what you own, follow reading orders, get what to read next — not a reader yet. Home onboarding is a three-step matte-black card (Add what you own → Put it in order → Check off, get next) with the catalog framed as secondary detail-fill and the reading order as the core. Library, Pull, TBR and Search empty states use the same framing; "Archival catalog" / "Personal catalog" labels are gone (brand sub is now "Reading-order tracker"). Boot screen and meta description carry the same promise. No Vision tab, seed/storage unchanged (`issue-one-tester:v1`, blank 0/0/0). Cache/service-worker bumped to v23 for changed modules.

Verification: `tests/onboarding-v23.mjs` asserts the core phrases, catalog-secondary framing, tab set without Vision, matte onboarding style and v23 refs. Live blank-state QA screenshot in the Vision workspace `issue-one-tester-qa-v23/`.

## v24 Reader for owned files (same release as v23 onboarding)

Onboarding copy updated: reader for DRM-free files you own; catalog secondary, reading order core. New `#reader` view (sidebar tool + Home button, still no Vision tab): upload/drag DRM-free CBZ, PDF or EPUB; files and page progress stored only on-device (IndexedDB `issue-one-reader-v1` + localStorage progress mirror). CBZ page reader (tap zones, arrows/space, slider), PDF via browser viewer with saved page, EPUB spine-chapter reader in a sandboxed frame with inlined images. Encrypted/DRM entries are refused; nothing is uploaded to a server and no pirated content is included or linked. Per-book Read links in the series drawer and on each reader book: Marvel and DC Universe Infinite search deep links, Kindle store search, and Libby search (Libby accepts no prefilled query by URL, so the link copies the title to paste). Remove-one / remove-all reader files restores the blank reader without touching the reading order (still blank 0/0/0 for a new tester). Cache/service-worker v24.

Verification: `tests/reader-v24.mjs` (in-memory CBZ zip/deflate + page sort, EPUB spine, PDF count, deep-link URLs, wiring) and updated onboarding test pass. Original 3-page sample CBZ / 2-chapter EPUB / 2-page PDF generated for QA (no copyrighted content); live upload → read → progress → remove → blank restore checked in mini Chrome, screenshots in Vision workspace `issue-one-tester-qa-v23/`.


## v25 — E Clean Home (2027-01-01)
Payday approved E Clean live; v24 backup at ~/Vision/Issue One Codex.backup-v24-2027-01-01-pre-e-clean on the Mac mini, GitHub v24 commit ead657bbdbecb26b3ea808f5c2c0d60dbb184f2e (rollback: restore that commit / re-upload backup).
Home rebuilt clean: B Cover-Forward Cinema hero (NEXT ISSUE banner, Latest read, red Continue), E Catalog (instant search, Character/Universe/Storyline/Creator browse, Owned/Pull/TBR/Read filters, cover grid badges + red progress), one Favorite Panels slideshow (triptych, caption, arrows + dots, tap opens honest panel-space placeholder — panel space not built yet). Removed reading-order rail, Your Feed, extra bottom sections. Preserved onboarding copy, Reader, UPC/ISBN lookup, next-read suggestions (Library/drawer), confirm-before-save, no Vision tab, blank 0/0/0.
Files: index.html, styles.css, sw.js, js/home.js, js/app.js, js/templates.js, tests.
Tests: node --check changed JS; homeDashboard unit checks (blank/onboarding/catalog+panels/no Feed/no Vision, populated hero/latest, pull/tbr filters, search empty, placeholder); onboarding + reader tests.
