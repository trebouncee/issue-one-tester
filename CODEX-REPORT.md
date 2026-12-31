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
