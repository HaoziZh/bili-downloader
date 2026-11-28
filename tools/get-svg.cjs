const fs = require('fs');
const UA = 'bili-downloader/1.0';
(async () => {
  const r = await fetch('https://upload.wikimedia.org/wikipedia/commons/1/12/Bilibili_2023.svg', { headers: { 'User-Agent': UA } });
  console.log('status', r.status);
  const t = await r.text();
  console.log('len', t.length);
  console.log(t.slice(0, 600));
  fs.writeFileSync('D:/pen_programs/bili-downloader/src/assets/dl/bili2023.svg', t, 'utf8');
})();
