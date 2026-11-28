const fs = require('fs');
const UA = 'bili-downloader/1.0 (logo fetch)';

async function api(params) {
  const q = new URLSearchParams(Object.assign({ format: 'json', origin: '*' }, params));
  const r = await fetch('https://commons.wikimedia.org/w/api.php?' + q.toString(), { headers: { 'User-Agent': UA } });
  return r.json();
}

(async () => {
  const s = await api({ action: 'query', list: 'search', srsearch: 'Bilibili logo', srnamespace: '6', srlimit: '20' });
  const titles = (s.query && s.query.search ? s.query.search : []).map((x) => x.title);
  console.log('hits:', titles.join(' | '));

  for (const t of titles) {
    const info = await api({ action: 'query', titles: t, prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '512' });
    const pages = info.query && info.query.pages ? info.query.pages : {};
    for (const k of Object.keys(pages)) {
      const ii = pages[k].imageinfo && pages[k].imageinfo[0];
      if (!ii) continue;
      const url = ii.thumburl || ii.url;
      console.log(t, '->', url, ii.width + 'x' + ii.height);
      try {
        const r2 = await fetch(url, { headers: { 'User-Agent': UA } });
        const buf = Buffer.from(await r2.arrayBuffer());
        const name = '_wm_' + t.replace(/^File:/, '').replace(/[^A-Za-z0-9._-]/g, '_');
        fs.writeFileSync('D:/pen_programs/bili-downloader/src/assets/dl/' + name, buf);
        console.log('   saved', name, buf.length);
      } catch (e) {
        console.log('   dl err', e.message);
      }
    }
  }
})();
