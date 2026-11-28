// 个人主页数据：我的信息 / 我的投稿 / 收藏夹 / 收藏内容
// 接口（宿主已验证，2026-11-21）：
//   GET /x/space/myinfo                                 （登录态，返回 mid/name/face）
//   GET /x/space/wbi/arc/search?mid=<me>&order=pubdate   （需 WBI）
//   GET /x/v3/fav/folder/created/list-all?up_mid=<me>    （收藏夹列表）
//   GET /x/v3/fav/resource/list?media_id&pn&ps&platform=web
import { getClient, ensureMixin, sessionState } from './session.js';
import { buildSignedQuery } from './bili/wbi.js';
import { normalizeImageUrl } from './imgurl.js';
import { fetchAuthorVideos } from './space.js';

export async function fetchMyInfo() {
  const c = getClient();
  const r = await c.request('/x/space/myinfo', null, {});
  if (!r.ok) return { ok: false, message: r.message || '个人信息获取失败' };
  const d = r.data || {};
  return {
    ok: true,
    mid: Number(d.mid) || sessionState().mid || 0,
    name: String(d.name || sessionState().uname || ''),
    face: normalizeImageUrl(d.face || sessionState().face || ''),
    sign: String(d.sign || ''),
    level: Number(d.level) || 0
  };
}

export async function fetchMyVideos(mid, pn) {
  return fetchAuthorVideos(mid, pn);
}

export async function fetchFavFolders(mid) {
  const c = getClient();
  const myMid = Number(mid) || Number(sessionState().mid) || 0;
  const r = await c.request('/x/v3/fav/folder/created/list-all', { up_mid: myMid }, {});
  if (!r.ok) return { ok: false, message: r.message || '收藏夹获取失败', folders: [] };
  const d = r.data || {};
  const list = (d.list || []).map(function (f) {
    return {
      id: Number(f.id) || 0,
      title: String(f.title || '收藏夹'),
      count: Number(f.media_count) || 0
    };
  });
  return { ok: true, folders: list };
}

// 收藏夹内容 → 统一 item（/x/v3/fav/resource/list 的 medias 结构）
export async function fetchFavItems(mediaId, pn) {
  const c = getClient();
  const page = Math.max(1, Math.floor(Number(pn) || 1));
  const r = await c.request(
    '/x/v3/fav/resource/list',
    { media_id: Number(mediaId) || 0, pn: page, ps: 20, platform: 'web' },
    {}
  );
  if (!r.ok) return { ok: false, message: r.message || '收藏内容获取失败', items: [] };
  const d = r.data || {};
  const medias = d.medias || [];
  const items = [];
  medias.forEach(function (m) {
    if (!m) return;
    const bvid = String(m.bvid || '');
    if (!bvid) return;
    items.push({
      kind: 'video',
      key: 'v:' + bvid,
      bvid: bvid,
      cid: 0,
      aid: Number(m.id) || 0,
      title: String(m.title || '未命名'),
      cover: normalizeImageUrl(m.cover || ''),
      up: String((m.upper && m.upper.name) || ''),
      upMid: String((m.upper && m.upper.mid) || ''),
      durationSec: Number(m.duration) || 0,
      view: Number((m.cnt_info && m.cnt_info.play) || 0),
      desc: String(m.intro || ''),
      created: Number(m.pubtime) || 0,
      source: 'fav'
    });
  });
  const total = Number(d.info && d.info.media_count) || items.length;
  return { ok: true, items: items, total: total, noMore: page * 20 >= total };
}
