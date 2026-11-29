// 会话优先级：①本应用自己扫码登录的 cookie（/userdisk/bili_downloader/session.json）
//            ②复用 LoliMedia 已登录的 cookie（/userdisk/loli/datas/bili_credentials.db）
// 后者是笔上公开文件，真机验证有效（mid 500740545）；新用户没有它，必须自己扫码登录。
import { createClient, cookieFromSession } from './bili/client.js';
import { getJson as curlJson } from './curlapi.js';
import { readText, writeTextAtomic, sh } from './shell.js';
import { logWarn } from './storage.js';

const CRED_PATHS = [
  '/userdisk/loli/datas/bili_credentials.db',
  '/userdisk/mdio/datas/bili_credentials.db'
];

const SESSION_FILE = '/userdisk/bili_downloader/session.json';
// 用户主动退出后写这个标记：不再偷偷借用 LoliMedia 的 cookie（否则「退出」看起来没生效）
const OPT_OUT_FILE = '/userdisk/bili_downloader/no_borrow';

const state = {
  ready: false,
  isLogin: false,
  mid: 0,
  uname: '',
  face: '',
  buvid3: '',
  cookie: '',
  source: '',
  error: ''
};

const wbiCache = { mixinKey: '', at: 0 };

let client = null;

function lowerKeys(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  Object.keys(obj).forEach(function (k) {
    out[String(k).toLowerCase()] = obj[k];
  });
  return out;
}

async function loadCred() {
  for (let i = 0; i < CRED_PATHS.length; i++) {
    const t = await readText(CRED_PATHS[i]);
    if (!t) continue;
    let j = null;
    try {
      j = JSON.parse(t);
    } catch (e) {
      continue;
    }
    const m = lowerKeys(j);
    if (m.sessdata) {
      return {
        sessdata: String(m.sessdata),
        bili_jct: String(m['bili_jct'] || ''),
        dedeuserid: String(m.dedeuserid || ''),
        buvid3: String(m.buvid3 || '')
      };
    }
  }
  return null;
}

// 本应用自己保存的登录态（扫码登录写入）
async function loadOwn() {
  const t = await readText(SESSION_FILE, 3000);
  if (!t) return null;
  let j = null;
  try {
    j = JSON.parse(t);
  } catch (e) {
    return null;
  }
  if (!j || !j.sessdata) return null;
  return {
    sessdata: String(j.sessdata),
    bili_jct: String(j.bili_jct || ''),
    dedeuserid: String(j.DedeUserID || j.dedeuserid || ''),
    buvid3: String(j.buvid3 || '')
  };
}

export function saveOwn(cookies, profile) {
  const p = profile || {};
  const body = JSON.stringify({
    sessdata: cookies.SESSDATA || '',
    bili_jct: cookies.bili_jct || '',
    DedeUserID: cookies.DedeUserID || '',
    buvid3: state.buvid3 || '',
    expiresAt: cookies.expiresAt || 0,
    mid: p.mid || 0,
    uname: p.uname || '',
    at: Date.now()
  });
  return writeTextAtomic(SESSION_FILE, body);
}

export function clearOwn() {
  const r = sh("rm -f '" + SESSION_FILE + "'");
  logWarn('BD session cleared ok=' + r.ok);
  return r.ok;
}

// 主动退出：清自己的登录态 + 打标记不再借用 LoliMedia
function writeOptOut() {
  sh(": > '" + OPT_OUT_FILE + "'");
}

function clearOptOut() {
  sh("rm -f '" + OPT_OUT_FILE + "'");
}

function hasOptOut() {
  return sh('/bin/test -f ' + OPT_OUT_FILE).ok;
}

// 扫码登录成功后应用新 cookie 并刷新 nav
export async function applyLogin(cookies, profile) {
  clearOptOut();
  const c = getClient();
  state.cookie = cookieFromSession({
    buvid3: state.buvid3,
    login: {
      SESSDATA: cookies.SESSDATA,
      bili_jct: cookies.bili_jct,
      DedeUserID: cookies.DedeUserID
    }
  });
  c.setCookie(state.cookie);
  state.source = 'own';
  state.ready = true;
  if (profile && profile.mid) {
    state.mid = Number(profile.mid) || 0;
    state.uname = profile.uname || state.uname;
    state.face = profile.face || state.face;
  }
  await saveOwn(cookies, profile || { mid: state.mid, uname: state.uname });
  const st = await refreshNav();
  logWarn('BD login applied isLogin=' + st.isLogin + ' uname=' + st.uname);
  return st;
}

export async function logout() {
  clearOwn();
  writeOptOut();
  const c = getClient();
  state.cookie = '';
  state.isLogin = false;
  state.mid = 0;
  state.uname = '';
  state.face = '';
  state.source = '';
  c.setCookie('');
  const st = await refreshNav();
  logWarn('BD logout -> source=' + state.source + ' isLogin=' + st.isLogin);
  return st;
}

export function sessionSource() {
  return state.source;
}

export function hasOwnSession() {
  return state.source === 'own';
}

export function getClient() {
  if (!client) client = createClient({});
  return client;
}

export function sessionState() {
  return state;
}

// 首次调用初始化会话（幂等）；成功后 state.isLogin/uname/face 可用
export async function ensureSession() {
  if (state.ready) return state;
  logWarn('BD session start');
  const c = getClient();
  const own = await loadOwn();
  const optedOut = hasOptOut();
  const cred = own || optedOut ? null : await loadCred();
  const picked = own || cred;
  state.source = own ? 'own' : cred ? 'loli' : '';
  logWarn('BD cred ' + (picked ? 'ok(' + state.source + ')' : 'none'));
  if (picked) {
    state.cookie = cookieFromSession({
      buvid3: picked.buvid3,
      login: {
        SESSDATA: picked.sessdata,
        bili_jct: picked.bili_jct,
        DedeUserID: picked.dedeuserid
      }
    });
    state.buvid3 = picked.buvid3;
  }
  if (state.cookie && !state.buvid3) {
    // 没有 buvid3 时空间接口容易被风控（-352/412），现场取一个
    try {
      const spi = await curlJson('https://api.bilibili.com/x/frontend/finger/spi', 'https://www.bilibili.com/');
      const b3 = spi && spi.ok && spi.data ? String(spi.data.b_3 || '') : '';
      if (b3) {
        state.buvid3 = b3;
        state.cookie = state.cookie + (state.cookie.indexOf('buvid3=') >= 0 ? '' : '; buvid3=' + b3);
        logWarn('BD buvid3 ok len=' + b3.length);
      }
    } catch (e) {
      logWarn('BD buvid3 err ' + ((e && e.message) || e));
    }
  }
  if (state.cookie) c.setCookie(state.cookie);
  state.ready = true;
  const st = await refreshNav();
  logWarn('BD nav login=' + state.isLogin + ' uname=' + state.uname + ' src=' + state.source + ' err=' + state.error);
  return st;
}

export async function refreshNav() {
  const c = getClient();
  const r = await c.request('/x/web-interface/nav', null, { acceptCodes: [-101] });
  if (r && r.ok) {
    const d = r.data || {};
    state.isLogin = d.isLogin === true;
    state.mid = Number(d.mid) || 0;
    state.uname = typeof d.uname === 'string' ? d.uname : '';
    state.face = typeof d.face === 'string' ? d.face : '';
    if (d.wbi_img && d.wbi_img.img_url && d.wbi_img.sub_url) {
      wbiCache.at = Date.now();
    }
  } else if (r) {
    state.error = r.message || '';
  }
  return state;
}

// WBI mixinKey（nav 响应里就有，30 分钟缓存）
export async function ensureMixin() {
  if (wbiCache.mixinKey && Date.now() - wbiCache.at < 30 * 60 * 1000) return wbiCache.mixinKey;
  const c = getClient();
  const r = await c.fetchWbiKeys();
  if (r && r.ok) {
    wbiCache.mixinKey = mixinFromKeys(r.imgKey, r.subKey);
    wbiCache.at = Date.now();
    return wbiCache.mixinKey;
  }
  return '';
}

// 与 services/bili/wbi.js 的 deriveMixinKey 同算法（此处避免循环依赖，单实现）
const MIXIN_TABLE = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38,
  41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36,
  20, 34, 44, 52
];

export function mixinFromKeys(imgKey, subKey) {
  const s = String(imgKey || '') + String(subKey || '');
  let out = '';
  for (let i = 0; i < MIXIN_TABLE.length; i++) {
    const idx = MIXIN_TABLE[i];
    if (idx >= 0 && idx < s.length) out += s.charAt(idx);
  }
  return out.slice(0, 32);
}

// 下载媒体时需要的请求头（CDN 校验 Referer，缺则 403 —— 真机实测）
export const MEDIA_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
export const MEDIA_REFERER = 'https://www.bilibili.com/';

export function cookieHeader() {
  return state.cookie || '';
}
