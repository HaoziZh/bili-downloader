// UP 主（作者页）数据：空间信息 / 粉丝数 / 投稿列表
// 接口（真机 + 宿主验证通过，2026-11-21）：
//   GET /x/space/wbi/acc/info?mid&platform=web&web_location=1550101      （需 WBI）
//   GET /x/space/wbi/arc/search?mid&ps&pn&order=pubdate&platform=web     （需 WBI）
//   GET /x/relation/stat?vmid=<mid>                                      （免签名，给 follower）
import { getClient, ensureMixin } from './session.js';
import { buildSignedQuery } from './bili/wbi.js';
import { normalizeImageUrl } from './imgurl.js';
import { getJson as curlJson } from './curlapi.js';
import { logWarn } from './storage.js';

export function fmtCount(n) {
  const v = Number(n) || 0;
  if (v >= 100000000) return (v / 100000000).toFixed(1) + '亿';
  if (v >= 10000) return (v / 10000).toFixed(1) + '万';
  return v > 0 ? String(v) : '0';
}

export function fmtDur(sec) {
  const n = Math.floor(Number(sec) || 0);
  if (n <= 0) return '';
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  const p2 = function (x) {
    return x < 10 ? '0' + x : String(x);
  };
  return h > 0 ? h + ':' + p2(m) + ':' + p2(s) : p2(m) + ':' + p2(s);
}

export function fmtTime(ts) {
  const n = Number(ts) || 0;
  if (!n) return '';
  const s = n > 1e12 ? n / 1000 : n;
  const d = new Date(s * 1000);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const dd = d.getDate();
  return y + '-' + (m < 10 ? '0' + m : m) + '-' + (dd < 10 ? '0' + dd : dd);
}

function signed(path, params, mixin) {
  const query = buildSignedQuery(params, mixin, Math.floor(Date.now() / 1000));
  // 先用 /bin/curl 直连（浏览器头 + Cookie 罐里的 cookie 由 curlapi 自己拼），
  // 失败再退回 jsapi.http —— space 端点对 jsapi 的 UA/TLS 指纹会 -352/412。
  return curlJson('https://api.bilibili.com' + path + '?' + query, 'https://space.bilibili.com/' + (params && params.mid ? params.mid : ''))
    .then(function (r) { return r; });
}

export async function fetchAuthor(mid, fallback) {
  const m = Number(mid) || 0;
  if (!(m > 0)) return { ok: false, message: '缺少 mid' };
  const fb = fallback || {};
  // 粉丝数/关注数：非 WBI 接口，curl 直连稳定
  const rel = await curlJson('https://api.bilibili.com/x/relation/stat?vmid=' + m, 'https://space.bilibili.com/' + m);
  const fans = rel && rel.ok && rel.data ? Number(rel.data.follower) || 0 : 0;
  // 空间信息：acc/info 对指纹/TLS 很敏感（-352 需 v_voucher），失败就用列表项兜底
  let d = {};
  let infoMsg = '';
  const mixin = fb.name ? null : await ensureMixin();
  if (mixin) {
    const info = await signed('/x/space/wbi/acc/info', { mid: m, platform: 'web', web_location: 1550101 }, mixin);
    if (info && info.ok) d = info.data || {};
    else infoMsg = (info && info.message) || '作者信息获取失败';
    if (infoMsg) logWarn('BD author info fallback ' + String(infoMsg).slice(0, 40));
  }
  const name = (typeof d.name === 'string' && d.name) || String(fb.name || '');
  if (!name) return { ok: false, message: infoMsg || '作者信息获取失败' };
  return {
    ok: true,
    mid: m,
    name: name,
    face: normalizeImageUrl(d.face || fb.face || ''),
    sign: typeof d.sign === 'string' ? d.sign : '',
    level: Number(d.level) || 0,
    fans: fans,
    following: rel && rel.ok && rel.data ? Number(rel.data.following) || 0 : 0,
    archiveCount: Number(d.archive_count) || 0,
    partial: !d.name
  };
}

// 投稿列表 → 统一 item
export async function fetchAuthorVideos(mid, pn) {
  const m = Number(mid) || 0;
  const page = Math.max(1, Math.floor(Number(pn) || 1));
  if (!(m > 0)) return { ok: false, message: '缺少 mid', items: [] };
  const mixin = await ensureMixin();
  if (!mixin) return { ok: false, message: '签名密钥获取失败', items: [] };
  let res = await signed(
    '/x/space/wbi/arc/search',
    { mid: m, ps: 12, pn: page, order: 'pubdate', platform: 'web', web_location: 1550101 },
    mixin
  );
  if (!res.ok) {
    // 空间接口偶发风控（-352/412），隔 700ms 重试一次
    await new Promise(function (r) { setTimeout(r, 700); });
    res = await signed(
      '/x/space/wbi/arc/search',
      { mid: m, ps: 12, pn: page, order: 'pubdate', platform: 'web', web_location: 1550101 },
      mixin
    );
  }
  if (!res.ok) return { ok: false, message: res.message || '投稿列表获取失败', items: [] };
  const d = res.data || {};
  const vlist = (d.list && d.list.vlist) || [];
  const items = [];
  vlist.forEach(function (v) {
    if (!v || !v.bvid) return;
    items.push({
      kind: 'video',
      key: 'v:' + v.bvid,
      bvid: v.bvid,
      cid: 0,
      aid: Number(v.aid) || 0,
      title: String(v.title || '未命名'),
      cover: normalizeImageUrl(v.pic || ''),
      up: String(v.author || ''),
      upMid: String(v.mid || m),
      durationSec: Number(v.length) || 0,
      view: Number(v.play) || 0,
      desc: String(v.description || ''),
      created: Number(v.created) || 0,
      source: 'space'
    });
  });
  const total = Number(d.page && d.page.count) || items.length;
  return { ok: true, items: items, total: total, noMore: page * 12 >= total };
}
