const fs = require('fs');
const { Resvg } = require('@resvg/resvg-js');

const raw = fs.readFileSync('D:/pen_programs/bili-downloader/src/assets/dl/bili2023.svg', 'utf8');
for (const w of [1200, 1240, 1280]) {
  let svg = raw
    .replace('width="1000"', 'width="' + w + '"')
    .replace('viewBox="0 0 1000 252.021"', 'viewBox="0 0 ' + w + ' 252.021"');
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: w * 2 }, background: 'rgba(0,0,0,0)' });
  fs.writeFileSync('D:/pen_programs/bili-downloader/src/assets/dl/wid_' + w + '.png', r.render().asPng());
  console.log('ok', w);
}
