/**
 * 扫码登录（B 站 TV 变体）：二维码内容走 passport 的 auth_code，
 * 轮询成功后 cookie 在响应 body 的 cookie_info.cookies[] 里（明文，可读）。
 *
 * 为什么用 /bin/curl 而不是 jsapi：passport 只收 form-urlencoded body，
 * 项目里没有随包 native httpjson（已删除 libs/），jsapi http 只会发 JSON。
 * curl 走 execShell 同步阻塞，单次 300~900ms，用户点「生成二维码」时无感。
 */
import { sh, readText } from './shell.js';
import { tvForm, TV_GEN_URL, TV_POLL_URL, parseGenerate, parsePoll } from './bili/qrlogin.js';

const UA =
  'Mozilla/5.0 (Linux; Android 12; arm64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const TMP_JSON = '/tmp/bd_login.json';

function tryParse(txt) {
  if (!txt) return { ok: false, stage: 'parse', message: '空响应' };
  try {
    const j = JSON.parse(txt);
    return {
      ok: true,
      code: Number(j.code),
      message: typeof j.message === 'string' ? j.message : '',
      data: j.data || null
    };
  } catch (e) {
    return { ok: false, stage: 'parse', message: '响应不是 JSON' };
  }
}

function postForm(url, body) {
  const cmd =
    "/bin/curl -sS -m 12 -A '" +
    UA +
    "' -H 'Content-Type: application/x-www-form-urlencoded' -X POST --data '" +
    body +
    "' '" +
    url +
    "' > " +
    TMP_JSON +
    ' 2>/dev/null';
  const t0 = Date.now();
  const r = sh(cmd);
  return { ok: r.ok, ms: Date.now() - t0 };
}

export async function generateQr() {
  const p = postForm(TV_GEN_URL, tvForm({}));
  if (!p.ok) return { ok: false, stage: 'transport', message: '申请二维码失败（curl 不可用）' };
  const txt = await readText(TMP_JSON, 3000);
  const r = parseGenerate(tryParse(txt));
  if (r.ok) r.ms = p.ms;
  return r;
}

export async function pollQr(authCode) {
  const p = postForm(TV_POLL_URL, tvForm({ auth_code: authCode }));
  if (!p.ok) return { state: 'error', stage: 'transport', message: '轮询失败（curl 不可用）' };
  const txt = await readText(TMP_JSON, 3000);
  return parsePoll(tryParse(txt));
}
