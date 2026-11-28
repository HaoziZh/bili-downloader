const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

(async () => {
  const r = await fetch('https://www.bilibili.com/', { headers: { 'User-Agent': UA } });
  const html = await r.text();
  const svgs = html.match(/<svg[\s\S]{0,4000}?<\/svg>/gi) || [];
  console.log('svg blocks', svgs.length);
  const hits = [];
  for (const s of svgs) {
    const vb = (s.match(/viewBox="([^"]+)"/) || [])[1] || '';
    const cls = (s.match(/class="([^"]*)"/) || [])[1] || '';
    const pid = (s.match(/id="([^"]*)"/) || [])[1] || '';
    if (/logo|nav|bili|brand|header/i.test(cls + ' ' + pid + ' ' + vb)) {
      hits.push({ vb, cls, pid, len: s.length });
    }
  }
  console.log('candidates', hits.length);
  hits.slice(0, 12).forEach((h) => console.log(JSON.stringify(h)));
  // 把候选写出来供后续渲染
  let i = 0;
  for (const h of hits) {
    i++;
    if (i > 6) break;
  }
  // 直接把所有含 "logo" 的 svg 存盘
  let n = 0;
  svgs.forEach((s) => {
    if (/logo/i.test(s.slice(0, 400))) {
      n++;
      fs.writeFileSync('D:/pen_programs/bili-downloader/src/assets/dl/navsvg_' + n + '.svg', s, 'utf8');
      console.log('saved navsvg_' + n, s.length);
    }
  });
})();
