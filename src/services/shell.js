// shell + 文件原语（P5 / RK3566 适配版）
//
// 与上游（X6/X7 Pro 固件）的区别 —— 都是真机实测结论：
//   - P5 框架**没有 fs 模块**，也没有 X6 Pro 上那个 global.execShell；
//     所以文件读写与命令执行全部下沉到随包分发的原生模块 `penio`
//     （libs/libjsapi_penio.so：execShell / readFile / writeFile / fileExists / fileSize / listDir / mkdirp）。
//   - execShell 语义不变：同步阻塞，返回 true/false，无 stdout。
//   - 工具路径不同：P5 的 curl / ffmpeg / ffprobe / test 在 /usr/bin，
//     /bin 下只有 busybox 那批（base64 / mkdir / rm / mv / sh / chmod / sleep）。
//     这里统一走 TOOL 表，运行时探测，两种固件都能用。
import * as penio from 'penio';

function pick(primary, fallback) {
  try {
    if (penio.fileExists(primary)) return primary;
  } catch (e) {}
  return fallback;
}

export const TOOL = {
  curl: pick('/usr/bin/curl', '/bin/curl'),
  ffmpeg: pick('/usr/bin/ffmpeg', '/bin/ffmpeg'),
  ffprobe: pick('/usr/bin/ffprobe', '/bin/ffprobe'),
  test: pick('/usr/bin/test', '/bin/test'),
  sh: '/bin/sh',
  base64: '/bin/base64',
  mkdir: '/bin/mkdir',
  rm: '/bin/rm',
  mv: '/bin/mv',
  chmod: '/bin/chmod',
  sleep: '/bin/sleep',
  miniappCli: pick('/usr/bin/miniapp_cli', '/bin/miniapp_cli')
};

// shell 单引号安全包裹（内部单引号转义成 '\''）
export function q(s) {
  return "'" + String(s == null ? '' : s).replace(/'/g, "'\\''") + "'";
}

// 工具路径集中修正：上游代码里散落着一堆写死的 /bin/curl、/bin/ffmpeg、/bin/test…
// P5 上这些在 /usr/bin（/bin/test 干脆没有），所有命令都过 sh()，
// 在这里统一改写一次，比逐个文件改字符串安全得多。
const PATH_FIX = [
  ['/bin/curl', TOOL.curl],
  ['/bin/ffmpeg', TOOL.ffmpeg],
  ['/bin/ffprobe', TOOL.ffprobe],
  ['/bin/test', TOOL.test],
  ['/bin/miniapp_cli', TOOL.miniappCli]
];

export function fixCmd(cmd) {
  let s = String(cmd == null ? '' : cmd);
  for (let i = 0; i < PATH_FIX.length; i++) {
    const from = PATH_FIX[i][0];
    const to = PATH_FIX[i][1];
    if (from !== to && s.indexOf(from) >= 0) s = s.split(from).join(to);
  }
  return s;
}

// 同步执行，返回 { ok, ms }
export function sh(cmd) {
  const t0 = Date.now();
  let ok = false;
  try {
    ok = penio.execShell(fixCmd(cmd)) === true;
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, err: (e && e.message) || 'throw' };
  }
  return { ok: ok, ms: Date.now() - t0 };
}

export function mkdirp(dir) {
  try {
    return { ok: penio.mkdirp(dir) === true };
  } catch (e) {
    return { ok: false, err: (e && e.message) || 'mkdirp' };
  }
}

export function rmrf(path) {
  return sh(TOOL.rm + ' -rf ' + q(path));
}

export function exists(path) {
  try {
    return penio.fileExists(path) === true;
  } catch (e) {
    return false;
  }
}

// 读文本：原生直读（同步），仍包成 Promise 保持调用方契约
export function readText(path, timeoutMs) {
  return new Promise(function (resolve) {
    try {
      const t = penio.readFile(path);
      resolve(typeof t === 'string' ? t : null);
    } catch (e) {
      resolve(null);
    }
  });
}

export function statSize(path) {
  return new Promise(function (resolve) {
    try {
      const n = penio.fileSize(path);
      resolve(typeof n === 'number' ? n : -1);
    } catch (e) {
      resolve(-1);
    }
  });
}

export function listDir(path) {
  try {
    const a = penio.listDir(path);
    return Array.isArray(a) ? a : [];
  } catch (e) {
    return [];
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// JS 字符串 → UTF-8 字节数组（QuickJS 无 TextEncoder）
export function utf8Bytes(str) {
  const s = String(str == null ? '' : str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const c2 = s.charCodeAt(i + 1);
      if (c2 >= 0xdc00 && c2 <= 0xdfff) {
        c = ((c - 0xd800) << 10) + (c2 - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

export function base64(str) {
  const bytes = utf8Bytes(str);
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    const b1 = i < bytes.length ? bytes[i++] : -1;
    const b2 = i < bytes.length ? bytes[i++] : -1;
    out += B64.charAt(b0 >> 2);
    out += B64.charAt(((b0 & 3) << 4) | (b1 < 0 ? 0 : b1 >> 4));
    out += b1 < 0 ? '=' : B64.charAt(((b1 & 15) << 2) | (b2 < 0 ? 0 : b2 >> 6));
    out += b2 < 0 ? '=' : B64.charAt(b2 & 63);
  }
  return out;
}

// 文本落盘：原生 writeFile 一次写完（不再走 base64 + shell 分块）
export function writeText(path, text) {
  const s = String(text == null ? '' : text);
  try {
    const ok = penio.writeFile(path, s) === true;
    return ok ? { ok: true, bytes: s.length } : { ok: false, err: 'writeFile' };
  } catch (e) {
    return { ok: false, err: (e && e.message) || 'writeFile' };
  }
}

// 文本落盘（先写临时文件再 mv，避免 LoliMedia/我们自己读到半截）
export function writeTextAtomic(path, text) {
  const tmp = path + '.tmp';
  const r = writeText(tmp, text);
  if (!r.ok) return r;
  const mv = sh(TOOL.mv + ' -f ' + q(tmp) + ' ' + q(path));
  if (mv.ok) return r;
  // mv 没成功（子进程 spawn 失败/被杀）时兜底：直接写目标文件，幂等
  const r2 = writeText(path, text);
  if (r2.ok) {
    rmrf(tmp);
    return r2;
  }
  return { ok: false, err: 'mv-fail:' + String(mv.err || mv.ok) };
}

export function nowMs() {
  return Date.now();
}
