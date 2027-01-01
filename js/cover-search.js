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
export function deriveCoverQuery(item) {
  const firstIssueTitle = text(item.firstIssueTitle);
  let title = (item.kind === 'run' && firstIssueTitle ? firstIssueTitle : text(item.title)).split(/\s+\+\s+/)[0];
  const variantMatch = title.match(/\s*[·•]\s*Cover\s+([A-Z])\b/i);
  const variant = variantMatch?.[1]?.toUpperCase() || text(item.variant).toUpperCase().match(/^(?:COVER\s+)?([A-Z])$/)?.[1] || '';
  title = title.replace(/\s*[·•]\s*Cover\s+[A-Z]\b.*$/i, '');
  const issue = title.match(/#\s*(\d+(?:\.\d+)?)/) || text(item.issueLabel).match(/#?\s*(\d+(?:\.\d+)?)/);
  const hint = year(title) || item.year || null;
  const isTrade = /\b(compact|tpb|omnibus|vol(?:ume)?\.?|edition)\b/i.test(title) || !issue;
  const series = title.replace(/\s*#\s*\d+(?:\.\d+)?.*$/, '')
    .replace(/\s*\((?:19|20)\d{2}\)/g, '')
    .replace(/\s+[—–-]\s+.*$/, '')
    .replace(/\s*\((?:run|era|by\b)[^)]*\).*$/i, '').trim();
  return {series, issueNumber:issue?.[1] || '', variant, firstIssueTitle, isTrade, year:hint};
}
export function collectMissingCovers(state) {
  return [['run', state.runs], ['pull', state.pullItems], ['shelf', state.physicalTbr?.items]]
    .flatMap(([kind, list]) => (list || []).filter(x => !x.archived && !x.cover && !x.coverKey)
      .map(x => {
        const item = {kind, id:x.id, title:text(x.title), issueLabel:kind === 'pull' ? text(x.issueLabel) : '',
          firstIssueTitle:kind === 'run' ? text(x.issues?.[0]?.title) : '', variant:text(x.variant),
          creator:text(x.creator || x.author || x.extra?.creator || x.extra?.author),
          publisher:[x.publisher,x.source,x.category,x.extra?.publisher].map(text).find(v => v && v.toLowerCase() !== 'indie') || '',
          year:year(x.releaseDate) || year(x.extra?.releaseDate) || year(x.title) || year(x.note),
          isbn:isbn(x.barcode) || isbn(x.isbn) || isbn(x.extra?.isbn)};
        return {...item, ...deriveCoverQuery(item)};
      }));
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
export async function searchCoverForItem(item, {fetcher = globalThis.fetch} = {}) {
  const q = deriveCoverQuery(item), errors = [];
  async function request(url, source) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetcher(url, {signal:controller.signal});
      if (!res.ok) throw new Error('Unavailable');
      return await res.json();
    } catch { errors.push(source); return null; }
    finally { clearTimeout(timer); }
  }
  const result = (status, candidates=[]) => ({status, candidate:candidates[0] || null, candidates:candidates.slice(0,3), errors});
  const pub = text(item.publisher).toLowerCase();
  const wikis = /\b(dc|dc comics)\b/.test(pub) ? ['dc'] : /marvel/.test(pub) ? ['marvel'] : ['dc','marvel'];
  async function wiki(seriesOnly=false) {
    for (const name of wikis) {
      const titles = seriesOnly ? [q.series + ' Vol 1', q.series] :
        [...Array.from({length:6}, (_,i) => q.series + ' Vol ' + (i+1) + ' ' + q.issueNumber),
          ...(/dc|marvel/.test(pub) ? [] : [q.series + ' ' + q.issueNumber])];
      const data = await request('https://' + name + '.fandom.com/api.php?action=query&prop=pageimages&piprop=original&titles=' +
        encodeURIComponent(titles.join('|')) + '&format=json&origin=*', name === 'dc' ? 'DC wiki' : 'Marvel wiki');
      const hits = Object.values(data?.query?.pages || {}).filter(p => p.original && p.original.height > p.original.width * 1.2)
        .map(p => ({title:p.title, cover:p.original.source.replace('/revision/latest', '/revision/latest/scale-to-width-down/600'),
          source:name === 'dc' ? 'DC wiki' : 'Marvel wiki', seriesCover:seriesOnly}))
        .filter(p => /^https:\/\//i.test(p.cover));
      if (hits.length) return hits.slice(0,3);
    }
    return [];
  }
  async function library() {
    const id = isbn(item.isbn);
    const fields = 'title,subtitle,author_name,first_publish_year,publish_year,publisher,isbn,cover_i';
    const data = await request('https://openlibrary.org/search.json?' + (id ? 'isbn=' + id : 'title=' + encodeURIComponent(q.series)) +
      '&limit=10&fields=' + fields, 'Open Library');
    const found = parseOpenLibrarySearch(data);
    if (id && !found.some(c => c.isbns.some(x => isbn(x) === id))) {
      const doc = (data?.docs || []).find(d => d.title && (d.isbn || []).some(x => isbn(x) === id));
      if (doc) found.push({title:fullTitle(doc.title,doc.subtitle), creators:doc.author_name || [], publisher:doc.publisher?.[0] || '',
        years:doc.publish_year || [], isbns:doc.isbn || [], cover:'https://covers.openlibrary.org/b/isbn/' + id + '-L.jpg?default=false', source:'Open Library'});
    }
    const ranked = found.map(c => ({...c,...scoreCandidate({...item,title:q.series},c)})).sort((a,b) => b.score-a.score)
      .filter(c => c.score >= 45).filter((c,i,a) => a.findIndex(x => x.cover === c.cover) === i);
    if (!ranked.length) return null;
    const best = ranked[0], exact = coreTitle(q.series) === coreTitle(best.title);
    const confident = best.confident || (!best.mismatch && exact && coreTitle(q.series).split(' ').length >= 2 &&
      (best.corroborated && best.score >= 63 || !ranked[1] || best.score-ranked[1].score >= 12));
    return result(confident ? 'confident' : 'confirm',ranked);
  }
  if (!q.series) return result('not-found');
  if (!q.isTrade && q.issueNumber) {
    const issues = await wiki();
    if (issues.length) return result(issues.length === 1 && (!q.variant || q.variant === 'A') ? 'confident' : 'confirm',issues);
    const series = await wiki(true);
    if (series.length) return result('confirm',series);
    const books = await library();
    if (books) return books;
  } else {
    const books = await library();
    if (books) return books;
    const series = await wiki(true);
    if (series.length) return result('confirm',series);
  }
  return result(errors.length ? 'error' : 'not-found');
}
