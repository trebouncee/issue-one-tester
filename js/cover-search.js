const text = v => String(v ?? '').trim();
export function normalizeTitle(v) {
  return text(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9#]+/g, ' ').trim().replace(/\s+/g, ' ');
}
export function coreTitle(v) {
  return normalizeTitle(text(v).replace(/\(\s*(?:19|20)\d{2}\s*\)/g, '')
    .replace(/(?:\s*[,.:–-]?\s*(?:vol(?:ume)?\.?|book|part|#)\s*\d+(?:\s*[-–]\s*\d+)?)\s*$/i, ''));
}
function isbn(v) {
  const s = text(v).replace(/[\s-]/g, '');
  return /^97[89]\d{10}$/.test(s) ? s : '';
}
function year(v) {
  const m = text(v).match(/\b((?:19|20)\d{2})\b/);
  return m ? Number(m[1]) : null;
}
export function collectMissingCovers(state) {
  return [['run', state.runs], ['pull', state.pullItems], ['shelf', state.physicalTbr?.items]]
    .flatMap(([kind, list]) => (list || []).filter(x => !x.archived && !x.cover && !x.coverKey)
      .map(x => ({kind, id:x.id, title:text(x.title), issueLabel:kind === 'pull' ? text(x.issueLabel) : '',
        creator:text(x.creator || x.author || x.extra?.creator || x.extra?.author),
        publisher:[x.publisher,x.source,x.category,x.extra?.publisher].map(text).find(v => v && v.toLowerCase() !== 'indie') || '',
        year:year(x.releaseDate) || year(x.extra?.releaseDate) || year(x.title) || year(x.note),
        isbn:isbn(x.barcode) || isbn(x.isbn) || isbn(x.extra?.isbn)})));
}
function volume(v) {
  const m = text(v).match(/(?:\b(?:vol(?:ume)?\.?|book|part)\s*|#\s*)(\d+)/i);
  return m ? Number(m[1]) : null;
}
function tokens(v) { return new Set(normalizeTitle(v).split(' ').filter(Boolean)); }
function overlap(a,b) { return [...a].filter(x => b.has(x)).length; }
export function scoreCandidate(item, cand) {
  let score = 0, corroborated = false, mismatch = false;
  const reasons = [];
  const add = (n, why, corroborate = false) => { score += n; reasons.push(why); if (corroborate) corroborated = true; };
  const a = normalizeTitle(item.title), b = normalizeTitle(cand.title);
  const ca = coreTitle(item.title), cb = coreTitle(cand.title);
  if (a && a === b) add(55, 'Exact title');
  else if (ca && ca === cb) add(48, 'Exact core title');
  else {
    const at = tokens(ca), bt = tokens(cb), ratio = overlap(at,bt) / Math.max(at.size,bt.size,1);
    if (ratio >= .6) add(Math.round(45 * ratio), 'Title overlap');
  }
  const iv = volume(item.issueLabel) ?? volume(item.title), cv = volume([cand.title,cand.subtitle].join(' '));
  if (iv !== null && cv !== null) {
    if (iv === cv) add(15, 'Issue or volume agrees', true);
    else { add(-25, 'Different volume'); mismatch = true; }
  }
  const years = (cand.years || []).map(Number).filter(Boolean);
  if (item.year && years.length) {
    const distance = Math.min(...years.map(y => Math.abs(y - Number(item.year))));
    if (distance <= 1) add(10, 'Year agrees', true);
    else if (distance > 2) add(-10, 'Different year');
  }
  const pubA = normalizeTitle(item.publisher), pubB = normalizeTitle(cand.publisher);
  if (pubA && pubB && (pubA === pubB || pubB.includes(pubA) || pubA.includes(pubB))) add(10, 'Publisher agrees', true);
  const surnames = v => text(v).toLowerCase().split(/[;,/&]+|\band\b/).map(s => s.trim().split(/\s+/).pop()).filter(Boolean);
  if (item.creator && (cand.creators || []).some(c => surnames(c).some(n => surnames(item.creator).includes(n)))) add(10, 'Creator agrees', true);
  const matchISBN = Boolean(isbn(item.isbn) && (cand.isbns || []).some(x => isbn(x) === isbn(item.isbn)));
  if (matchISBN) add(40, 'ISBN agrees');
  return {score, confident:!mismatch && (matchISBN || (score >= 72 && corroborated)), corroborated, mismatch, reasons};
}
function fullTitle(title, subtitle) {
  const t = text(title), sub = text(subtitle);
  return sub && !normalizeTitle(t).includes(normalizeTitle(sub)) ? t + ': ' + sub : t;
}
export function parseOpenLibrarySearch(data) {
  return (data?.docs || []).filter(d => d.title && d.cover_i).map(d => ({
    title:fullTitle(d.title, d.subtitle), subtitle:d.subtitle || '', creators:d.author_name || [], publisher:d.publisher?.[0] || '',
    years:[...(d.publish_year || (d.first_publish_year ? [d.first_publish_year] : []))].sort((a,b) => a-b), isbns:d.isbn || [],
    cover:'https://covers.openlibrary.org/b/id/' + encodeURIComponent(d.cover_i) + '-L.jpg', source:'Open Library'
  }));
}
export function parseGoogleBooks(data) {
  return (data?.items || []).map(x => x.volumeInfo || {}).filter(d => d.title && d.imageLinks?.thumbnail).map(d => ({
    title:fullTitle(d.title, d.subtitle), subtitle:d.subtitle || '', creators:d.authors || [], publisher:d.publisher || '',
    years:year(d.publishedDate) ? [year(d.publishedDate)] : [], isbns:(d.industryIdentifiers || []).map(i => i.identifier),
    cover:String(d.imageLinks.thumbnail).replace(/^http:/i,'https:').replace(/([?&])edge=curl(?:&|$)/, '$1').replace(/[?&]$/, ''),
    source:'Google Books'
  })).filter(c => /^https:\/\//i.test(c.cover));
}
export async function searchCoverForItem(item, {fetcher = globalThis.fetch, delay = ms => new Promise(r => setTimeout(r,ms))} = {}) {
  const errors = [], found = [];
  async function request(url, source) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetcher(url, {signal:controller.signal});
        if (res.status === 429 && !attempt) { clearTimeout(timer); await delay(1000); continue; }
        if (!res.ok) throw new Error('HTTP ' + res.status + (res.status === 429 ? ' (rate limited)' : ''));
        return await res.json();
      } catch (e) { errors.push(source + ': ' + (e.message || 'Network error')); return null; }
      finally { clearTimeout(timer); }
    }
  }
  const itemISBN = isbn(item.isbn);
  const fields = 'title,subtitle,author_name,first_publish_year,publish_year,publisher,isbn,cover_i';
  const ol = await request('https://openlibrary.org/search.json?' + (itemISBN ? 'isbn=' + itemISBN : 'title=' + encodeURIComponent(item.title || '')) + '&limit=10&fields=' + fields, 'Open Library');
  if (ol) {
    found.push(...parseOpenLibrarySearch(ol));
    // ISBN-confirmed edition with no cover_i: the ISBN cover endpoint is
    // metadata-confirmed here, and ?default=false 404s instead of a blank.
    if (itemISBN && !found.some(c => (c.isbns || []).some(x => isbn(x) === itemISBN))) {
      const doc = (ol.docs || []).find(d => d.title && (d.isbn || []).some(x => isbn(x) === itemISBN));
      if (doc) found.push({title:fullTitle(doc.title, doc.subtitle), subtitle:doc.subtitle || '', creators:doc.author_name || [],
        publisher:doc.publisher?.[0] || '', years:doc.publish_year || [], isbns:doc.isbn || [],
        cover:'https://covers.openlibrary.org/b/isbn/' + itemISBN + '-L.jpg?default=false', source:'Open Library'});
    }
  }
  const gbQuery = itemISBN ? 'isbn:' + itemISBN : 'intitle:"' + String(item.title || '').replace(/"/g, '') + '"';
  const gb = await request('https://www.googleapis.com/books/v1/volumes?q=' + encodeURIComponent(gbQuery) + '&maxResults=10&printType=books', 'Google Books');
  if (gb) found.push(...parseGoogleBooks(gb));
  const ranked = found.map(c => ({...c, ...scoreCandidate(item,c)})).sort((a,b) => b.score-a.score);
  const unique = ranked.filter((c,i) => ranked.findIndex(x => x.cover === c.cover) === i);
  const best = unique[0];
  if (!best || (best.score < 45 && !best.reasons.includes('ISBN agrees'))) return {status:errors.length >= 2 ? 'error' : 'not-found', candidate:null, candidates:[], errors};
  const distinctive = coreTitle(item.title).split(' ').filter(Boolean).length >= 2;
  const exactCore = coreTitle(item.title) === coreTitle(best.title);
  const confident = best.confident || (!best.mismatch && distinctive && exactCore &&
    ((best.corroborated && best.score >= 63) || (!unique[1] || best.score - unique[1].score >= 12)));
  return {status:confident ? 'confident' : 'confirm', candidate:best, candidates:unique.filter(c => c.score >= 45).slice(0,3), errors};
}
