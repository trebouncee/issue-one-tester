# v18 receipt import

Receipt text is parsed locally into editable candidates. Matching titles are looked up, duplicates within the pasted receipt are suppressed, and nothing is saved until accepted and added. Prices and quantities are retained for pull entries.

## Parser verification

| Input | Result |
| --- | --- |
| Static #1 Cover A $3.99 Qty 2 | Static, #1, Cover A, 3.99, qty 2 |
| Miles Morales Spider-Man #3 $4.99 | Miles Morales Spider-Man, #3, 4.99, qty 1 |
| Watchmen TPB $19.99 | Watchmen TPB, 19.99, qty 1 |
| Subtotal, tax, total and repeated item | Ignored / deduplicated |

Receipt, scan/import, photo-import and next-reads tests passed. Browser QA used synthetic text and left the collection blank.

## Backend gap

The client handles pasted text, local OCR and barcode decoding with downloadable libraries, best-effort catalog searches and local confirmation. It cannot connect to a mailbox or receive forwarded email, reliably identify arbitrary covers and spines, or maintain a comprehensive shared catalog. A fuller service would need a receipt intake address or mailbox connection, server-side image recognition and OCR, catalog matching, durable deduplication and a review queue. It would also need user authentication, consent and retention controls for email and images, access isolation, and a budget for hosting, recognition and catalog usage. These services are not implemented.
