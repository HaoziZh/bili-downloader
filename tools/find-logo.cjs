const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

(async () => {
  const r = await fetch('https://www.bilibili.com/', { headers: { 'User-Agent': UA } });
  const html = await r.text();
  console.log('status', r.status, 'len', html.length);
  const re = /(https?:)?\/\/[a-z0-9.\-]*hdslb\.com\/[^"' )]+\.(?:svg|png)/gi;
  const set = new Set();
  let m;
  while ((m = re.exec(html))) set.add(m[0].startsWith('//') ? 'https:' + m[0] : m[0]);
  const list = Array.from(set).filter((u) => /logo|bili|nav|header|brand/i.test(u));
  console.log('candidates', list.length);
  list.slice(0, 40).forEach((u) => console.log(u));
  fs.writeFileSync('D:/pen_programs/bili-downloader/_logo_urls.txt', list.join('\n'), 'utf8');
})();
