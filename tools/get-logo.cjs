const fs = require('fs');
const path = require('path');
const out = 'D:/pen_programs/bili-downloader/src/assets/dl';
fs.mkdirSync(out, { recursive: true });

const urls = [
  ['https://www.bilibili.com/favicon.ico', 'favicon.ico'],
  ['https://i0.hdslb.com/bfs/static/jinkela/long/images/512.png', 'bili512.png'],
  ['https://s1.hdslb.com/bfs/static/jinkela/long/images/logo.png', 's1logo.png'],
  ['https://www.bilibili.com/apple-touch-icon.png', 'touch.png'],
  ['https://i0.hdslb.com/bfs/static/laputa-home/client/assets/logo.png', 'laputa.png']
];

(async () => {
  for (const [u, name] of urls) {
    try {
      const r = await fetch(u, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Referer: 'https://www.bilibili.com/'
        }
      });
      const buf = Buffer.from(await r.arrayBuffer());
      console.log(name, r.status, buf.length, r.headers.get('content-type'));
      if (r.ok && buf.length > 500) fs.writeFileSync(path.join(out, name), buf);
    } catch (e) {
      console.log(name, 'ERR', e.message);
    }
  }
})();
