// shell + 文件原语（真机实测结论，appid 8001795325325326 探针）：
//   - global.Global().execShell(str) **同步阻塞**，返回 true/false，无 stdout
//   - 用 `{ cmd ; echo $? > rc.txt ; } > log 2>&1 &` 可后台跑 curl，立即返回（24ms）
//   - fs.readFile/stat 返回 Promise；fs 模块没有 writeFile
//   - 写文本只能借 shell：echo '<base64>' | /bin/base64 -d > path（分块 >> 追加）
//   - 设备有 /bin/curl /bin/base64 /bin/ffmpeg /bin/ffprobe /bin/mkdir /bin/rm /bin/mv
import fsDefault from 'fs';
import globalModule from 'global';

let gInst = null;

// 不同固件的 'global' 导出形态不一样：有的是 { Global }，有的只有 default，有的直接是构造函数
function globalCtor() {
  const m = globalModule || {};
  const cands = [];
  if (m && typeof m.Global === 'function') cands.push(m.Global);
  if (m && m.default) {
    if (typeof m.default === 'function') cands.push(m.default);
    if (m.default && typeof m.default.Global === 'function') cands.push(m.default.Global);
  }
  if (typeof m === 'function') cands.push(m);
  return cands;
}

function g() {
  if (!gInst) {
    const cs = globalCtor();
    for (let i = 0; i < cs.length; i++) {
      try {
        const inst = new cs[i]();
        if (inst && typeof inst.execShell === 'function') {
          gInst = inst;
          break;
        }
      } catch (e) {
        // 换下一个候选
      }
    }
  }
  return gInst;
}

// shell 单引号安全包裹（内部单引号转义成 '\''）
export function q(s) {
  return "'" + String(s == null ? '' : s).replace(/'/g, "'\\''") + "'";
}

// 同步执行，返回 { ok, ms }
export function sh(cmd) {
  const t0 = Date.now();
  const inst = g();
  if (!inst || typeof inst.execShell !== 'function') return { ok: false, ms: 0, err: 'no-execShell' };
  let r = false;
  try {
    r = inst.execShell(cmd);
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, err: (e && e.message) || 'throw' };
  }
  return { ok: r === true, ms: Date.now() - t0 };
}

export function mkdirp(dir) {
  return sh('/bin/mkdir -p ' + q(dir));
}

export function rmrf(path) {
  return sh('/bin/rm -rf ' + q(path));
}

export function exists(path) {
  try {
    const inst = g();
    if (inst && typeof inst.fileExists === 'function') return inst.fileExists(path) === true;
  } catch (e) {}
  return false;
}

export function readText(path, timeoutMs) {
  return new Promise(function (resolve) {
    let settled = false;
    const limit = timeoutMs || 3000;
    const guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      resolve(null);
    }, limit);
    const finish = function (v) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      resolve(v);
    };
    try {
      const p = fsDefault.readFile(path);
      if (p && p.then) {
        p.then(function (d) {
          finish(typeof d === 'string' ? d : d == null ? '' : String(d));
        }).catch(function () {
          finish(null);
        });
      } else {
        finish(null);
      }
    } catch (e) {
      finish(null);
    }
  });
}

export function statSize(path) {
  return new Promise(function (resolve) {
    try {
      const p = fsDefault.stat(path);
      if (p && p.then) {
        p.then(function (st) {
          if (!st) return resolve(-1);
          if (typeof st.size === 'number') return resolve(st.size);
          if (typeof st === 'number') return resolve(st);
          resolve(-1);
        }).catch(function () {
          resolve(-1);
        });
      } else {
        resolve(-1);
      }
    } catch (e) {
      resolve(-1);
    }
  });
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

// 文本落盘：分块 base64 解码追加（单条 shell 命令 ≤ CHUNK*4/3 字符，避免命令行过长）
const CHUNK = 6000;

export function writeText(path, text) {
  const b64 = base64(text);
  const head = '/bin/rm -f ' + q(path);
  let cmd = head + ' ; ';
  let i = 0;
  let first = true;
  while (i < b64.length) {
    const part = b64.slice(i, i + CHUNK);
    i += CHUNK;
    cmd +=
      'printf %s ' +
      q(part) +
      ' | /bin/base64 -d >> ' +
      q(path) +
      ' ; ';
    if (cmd.length > 7000 || i >= b64.length) {
      const r = sh(cmd);
      if (!r.ok) return r;
      cmd = '';
      first = false;
    }
  }
  return { ok: true, bytes: b64.length, first: first };
}

// 文本落盘（先写临时文件再 mv，避免 LoliMedia/我们自己读到半截）
export function writeTextAtomic(path, text) {
  const tmp = path + '.tmp';
  const r = writeText(tmp, text);
  if (!r.ok) return r;
  return sh('/bin/mv -f ' + q(tmp) + ' ' + q(path));
}

export function nowMs() {
  return Date.now();
}
