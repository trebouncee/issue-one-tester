import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listZipEntries, extractZipEntry, cbzPages, epubPackage, pdfInfo, readLinksFor, cleanTitle, formatOf } from '../js/reader.js';

// Deep links
const links = Object.fromEntries(readLinksFor('Absolute Batman #1').map((l) => [l.label, l]));
assert.ok(links.Marvel.href.startsWith('https://www.marvel.com/search?content_type=comics'));
assert.ok(links.Marvel.href.includes(encodeURIComponent('Absolute Batman #1')));
assert.ok(links['DC Universe Infinite'].href.startsWith('https://www.dcuniverseinfinite.com/search?group=comics&q='));
assert.equal(links.Libby.href, 'https://libbyapp.com/search');
assert.equal(links.Libby.copyTitle, 'Absolute Batman #1');
assert.ok(links.Kindle.href.startsWith('https://www.amazon.com/s?i=digital-text&k='));
assert.equal(cleanTitle('My_Comic_Vol.1.cbz'), 'My Comic Vol.1');
assert.equal(formatOf('book.EPUB'), 'epub');
assert.equal(formatOf('book.cbr'), '');

// Build a tiny stored+deflated CBZ in memory (original bytes, no content)
import zlib from 'node:zlib';
function zip(files) {
  const chunks = []; const central = []; let offset = 0;
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  for (const [name, data, deflate] of files) {
    const nameBuf = Buffer.from(name); const raw = Buffer.from(data);
    const comp = deflate ? zlib.deflateRawSync(raw) : raw;
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(deflate ? 8 : 0, 10); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}
const cbz = zip([
  ['page-002.png', 'PNG-PAGE-TWO-'.repeat(40), true],
  ['page-001.png', 'PNG-PAGE-ONE', false],
  ['notes.txt', 'ignore me', false],
  ['__MACOSX/._page-001.png', 'junk', false],
]);
const buf = cbz.buffer.slice(cbz.byteOffset, cbz.byteOffset + cbz.byteLength);
const pages = cbzPages(listZipEntries(buf));
assert.deepEqual(pages.map((p) => p.name), ['page-001.png', 'page-002.png']);
assert.equal(new TextDecoder().decode(await extractZipEntry(buf, pages[0])), 'PNG-PAGE-ONE');
assert.ok(new TextDecoder().decode(await extractZipEntry(buf, pages[1])).startsWith('PNG-PAGE-TWO'));

// EPUB package parsing
const pkg = epubPackage(
  '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
  '<package><metadata><dc:title>Sample Book</dc:title></metadata><manifest>' +
  '<item id="c1" href="text/ch1.xhtml"/><item id="c2" href="text/ch2.xhtml"/></manifest>' +
  '<spine><itemref idref="c2"/><itemref idref="c1"/></spine></package>');
assert.equal(pkg.title, 'Sample Book');
assert.deepEqual(pkg.chapters, ['OEBPS/text/ch2.xhtml', 'OEBPS/text/ch1.xhtml']);

// PDF page count
const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Pages /Count 12 >> endobj\n<< /Title (My Comic) >>');
assert.deepEqual(pdfInfo(pdf.buffer), { total: 12, title: 'My Comic' });

// Copy + wiring
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
assert.ok(read('../js/home.js').includes('Now with a reader for files you own'));
assert.ok(read('../js/templates.js').includes('readLinksHTML(run.title)'));
assert.ok(read('../js/app.js').includes("'reader'"));
assert.ok(read('../sw.js').includes('./js/reader.js?v=33'));
console.log('v24 reader: CBZ zip/pages, EPUB spine, PDF count, deep links and wiring passed.');
