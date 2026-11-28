const UA = 'bili-downloader/1.0 (logo)';
async function api(params) {
  const q = new URLSearchParams(Object.assign({ format: 'json', origin: '*' }, params));
  const r = await fetch('https://commons.wikimedia.org/w/api.php?' + q.toString(), { headers: { 'User-Agent': UA } });
  const t = await r.text();
  if (!t.trim().startsWith('{')) return { err: t.slice(0, 100) };
  return JSON.parse(t);
}
(async () => {
  for (const term of ['Bilibili icon', 'Bilibili wordmark', 'Bilibili logo svg']) {
    const s = await api({ action: 'query', list: 'search', srsearch: term, srnamespace: '6', srlimit: '15' });
    if (s.err) { console.log(term, 'ERR', s.err); continue; }
    const titles = (s.query.search || []).map((x) => x.title);
    console.log(term, '=>', titles.join(' | '));
  }
})();
