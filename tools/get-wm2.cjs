const fs = require('fs');
const UA = 'bili-downloader/1.0 (logo)';
const list = [1200, 1000, 960];

(async () => {
  for (const w of list) {
    const u = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Bilibili_2023.svg/' + w + 'px-Bilibili_2023.svg.png';
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA } });
      console.log(w, r.status, r.headers.get('content-type'));
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      fs.writeFileSync('D:/pen_programs/bili-downloader/src/assets/dl/wm_' + w + '.png', buf);
      console.log('  saved bytes=' + buf.length + ' dim=' + buf.readUInt32BE(16) + 'x' + buf.readUInt32BE(20));
    } catch (e) {
      console.log(w, 'ERR', e.message);
    }
  }
})();
