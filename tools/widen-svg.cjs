const fs = require('fs');
const { Resvg } = require('@resvg/resvg-js');

const raw = fs.readFileSync('D:/pen_programs/bili-downloader/src/assets/dl/bili2023.svg', 'utf8');

for (const w of [1040, 1080, 1120, 1160]) {
  let svg = raw
    .replace(/width="1000"/, 'width="' + w + '"')
    .replace(/height="252\.021"/, 'height="252.021"')
    .replace(/viewBox="0 0 1000 252\.021"/, 'viewBox="0 0 ' + w + ' 252.021"');
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: w * 2 }, background: 'rgba(0,0,0,0)' });
  const png = r.render().asPng();
  const out = 'D:/pen_programs/bili-downloader/src/assets/dl/wid_' + w + '.png';
  fs.writeFileSync(out, png);
  const b = fs.readFileSync(out);
  console.log(w, 'w', b.readUInt32BE(16), 'h', b.readUInt32BE(20), 'bytes', b.length);
}
