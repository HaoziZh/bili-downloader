const fs = require('fs');
const UA = 'bili-downloader/1.0';

const candidates = [
  'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Bilibili_2023.svg/1200px-Bilibili_2023.svg.png',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Bilibili_2023.svg/1000px-Bilibili_2023.svg.png'
];

(async () => {
  for (const u of candidates) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA } });
      console.log(r.status, r.headers.get('content-type'), u.slice(-40));
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      console.log('bytes', buf.length, 'w', buf.readUInt32BE ? null : null);
      fs.writeFileSync('D:/pen_programs/bili-downloader/src/assets/dl/wm_full.png', buf);
      break;
    } catch (e) {
      console.log('ERR', e.message);
    }
  }
})();
