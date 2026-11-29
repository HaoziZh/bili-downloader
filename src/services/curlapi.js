// 用设备自带 /bin/curl 发 B 站 API GET。
// 为什么要有它：/x/space/wbi/* 这类指纹敏感接口走 $falcon.jsapi.http 会被风控
// （-352 需 v_voucher / 412），而 curl 直连带浏览器头可以通过（真机实测）。
import { sh, readText } from './shell.js';
import { logWarn } from './storage.js';
import { sessionState } from './session.js';

const OUT = '/tmp/bd_curl_api.json';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function q(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

export async function getJson(url, referer) {
  const st = sessionState();
  const cookie = (st && st.cookie) || '';
  const parts = [
    '/bin/curl -sS -m 15 -A ' + q(UA),
    '-H ' + q('Accept: application/json, text/plain, */*'),
    '-H ' + q('Accept-Language: zh-CN,zh;q=0.9'),
    '-H ' + q('Referer: ' + (referer || 'https://www.bilibili.com/')),
    '-H ' + q('Origin: https://space.bilibili.com')
  ];
  if (cookie) parts.push('-H ' + q('Cookie: ' + cookie));
  parts.push('-o ' + OUT);
  parts.push(q(url));
  const r = sh(parts.join(' ') + ' ; echo EXIT=$?');
  const txt = await readText(OUT, 4000);
  let json = null;
  try {
    json = JSON.parse(String(txt || '').trim());
  } catch (e) {
    logWarn('CURL bad json url=' + String(url).slice(0, 90) + ' len=' + String(txt || '').length);
    return { ok: false, code: -1, message: '返回不是 JSON', data: null, raw: txt };
  }
  const code = Number(json.code);
  if (code === 0) return { ok: true, code: 0, data: json.data, message: 'ok' };
  logWarn('CURL code=' + code + ' msg=' + String(json.message || '').slice(0, 60));
  return { ok: false, code: code, message: json.message || ('code ' + code), data: json.data };
}
