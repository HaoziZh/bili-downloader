const fs = require('fs');
const src = fs.readFileSync('src/pages/index/index.vue', 'utf8');
const cssStart = src.indexOf('<style scoped>');
const css = src.slice(cssStart, src.indexOf('</style>', cssStart));

const SW = 960, SH = 266; // device viewport

function px(val) {
  const m = String(val).trim().match(/^([\d.]+)(vw|vh|px)$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (m[2] === 'vw') return n * SW / 100;
  if (m[2] === 'vh') return n * SH / 100;
  return n;
}

// split rules
const rules = [];
const re = /([^{}]+)\{([^{}]*)\}/g;
let m;
while ((m = re.exec(css))) {
  const sel = m[1].trim().replace(/\s+/g, ' ');
  const body = m[2];
  const get = (k) => {
    const mm = body.match(new RegExp('(?:^|;)\\s*' + k + '\\s*:\\s*([^;]+)'));
    return mm ? mm[1].trim() : null;
  };
  rules.push({ sel, get });
}

const bySel = {};
for (const r of rules) bySel[r.sel] = r;

const problems = [];
for (const r of rules) {
  const h = r.get('height');
  const lh = r.get('line-height');
  const fs_ = r.get('font-size');
  if (!h || !fs_) continue;
  const hpx = px(h), fpx = px(fs_);
  if (hpx == null || fpx == null) continue;
  const need = fpx * 1.45;
  if (hpx < need) {
    problems.push({ sel: r.sel, h, hpx: Math.round(hpx), fs: fs_, fpx: Math.round(fpx), need: Math.round(need) });
  }
}
// line-height vs font-size sanity
const lhProblems = [];
for (const r of rules) {
  const lh = r.get('line-height'), fs_ = r.get('font-size');
  if (!lh || !fs_) continue;
  const lhpx = px(lh), fpx = px(fs_);
  if (lhpx == null || fpx == null) continue;
  if (lhpx < fpx * 1.15) lhProblems.push({ sel: r.sel, lh, lhpx: Math.round(lhpx), fs: fs_, fpx: Math.round(fpx) });
}

console.log('== height too small for font (text would clip) ==');
problems.forEach(p => console.log(`  ${p.sel.padEnd(14)} height:${p.h} (${p.hpx}px)  font:${p.fs} (${p.fpx}px)  need>=${p.need}px`));
console.log('== line-height too tight ==');
lhProblems.forEach(p => console.log(`  ${p.sel.padEnd(14)} line-height:${p.lh} (${p.lhpx}px) font:${p.fs} (${p.fpx}px)`));
console.log('rules', rules.length, 'heightProblems', problems.length, 'lhProblems', lhProblems.length);
