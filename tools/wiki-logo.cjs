const fs = require('fs');
const UA = 'bili-downloader/1.0 (logo fetch, contact: local)';

const API = (host) => 'https://' + host + '/w/api.php';

async function get(host, params) {
  const q = new URLSearchParams(Object.assign({ format: 'json', origin: '*' }, params));
  const r = await fetch(API(host) + '?' + q.toString(), { headers: { 'User-Agent': UA } });
  const txt = await r.text();
  if (!txt.trim().startsWith('{')) return { err: txt.slice(0, 120) };
  return JSON.parse(txt);
}

(async () => {
  // 从中文维基条目信息框取官方 logo
  const page = await get('zh.wikipedia.org', { action: 'query', titles: 'bilibili', prop: 'pageimages|images', piprop: 'original|thumbnail', pithumbsize: '800', imlimit: '50' });
  if (page.err) { console.log('page err', page.err); return; }
  const pages = page.query.pages;
  for (const k of Object.keys(pages)) {
    const p = pages[k];
    console.log('title', p.title);
    if (p.original) console.log('original', p.original.source, p.original.width + 'x' + p.original.height);
    if (p.thumbnail) console.log('thumb', p.thumbnail.source);
    (p.images || []).filter((i) => /logo|bilibili/i.test(i.title)).slice(0, 10).forEach((i) => console.log('  img', i.title));
  }
})();
