/**
 * 把二维码矩阵渲染成 1-bit 灰度 PNG（无压缩 stored deflate），
 * 再用 shell + base64 落盘，交给 <image src="file://..."> 显示。
 *
 * 为什么不用一堆 div 画格子：QR 33~45 阶 × 每条 run 都有节点，整页上千个
 * 节点在笔上会明显掉帧；PNG 一次落盘只花 2~4KB，显示是原生解码。
 */
import { sh } from './shell.js';

/* ---------------- CRC32 / Adler32 ---------------- */
const CRC_TABLE = (function () {
  const t = new Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes, start, end) {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes, start, end) {
  let a = 1;
  let b = 0;
  for (let i = start; i < end; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/* ---------------- 字节工具 ---------------- */
function be32(n) {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function le16(n) {
  return [n & 0xff, (n >>> 8) & 0xff];
}

function ascii(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
  return out;
}

function chunk(type, data) {
  const t = ascii(type);
  const body = t.concat(data);
  const len = be32(data.length);
  const crc = be32(crc32(body, 0, body.length));
  return len.concat(body, crc);
}

/* ---------------- zlib(stored) ---------------- */
function zlibStored(raw) {
  const out = [0x78, 0x01];
  let i = 0;
  do {
    const n = Math.min(65535, raw.length - i);
    const final = i + n >= raw.length ? 1 : 0;
    out.push(final);
    out.push(...le16(n));
    out.push(...le16(n ^ 0xffff));
    for (let k = 0; k < n; k++) out.push(raw[i + k]);
    i += n;
  } while (i < raw.length);
  out.push(...be32(adler32(raw, 0, raw.length)));
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64Bytes(arr) {
  let out = '';
  const n = arr.length;
  for (let i = 0; i < n; i += 3) {
    const b0 = arr[i];
    const b1 = i + 1 < n ? arr[i + 1] : 0;
    const b2 = i + 2 < n ? arr[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < n ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < n ? B64[b2 & 63] : '=';
  }
  return out;
}

/* ---------------- 矩阵 → PNG ---------------- */
export function pngFromGrid(grid, targetPx, quiet) {
  const n = grid.length;
  const q = quiet == null ? 2 : quiet;
  const px = Math.max(80, Math.min(200, targetPx || 152));
  const scale = Math.max(2, Math.floor(px / (n + q * 2)));
  const size = (n + q * 2) * scale;
  const rowBytes = Math.ceil(size / 8);

  // 全白底
  const raw = [];
  for (let y = 0; y < size; y++) {
    raw.push(0); // filter: none
    const rowStart = raw.length;
    for (let k = 0; k < rowBytes; k++) raw.push(0xff);
    const gy = Math.floor(y / scale) - q;
    if (gy < 0 || gy >= n) continue;
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / scale) - q;
      if (gx < 0 || gx >= n) continue;
      if (grid[gy][gx]) {
        const byte = rowStart + (x >> 3);
        raw[byte] = raw[byte] & ~(0x80 >> (x & 7));
      }
    }
  }

  const ihdr = [].concat(
    be32(size),
    be32(size),
    [1, 0, 0, 0, 0] // bitDepth=1, colorType=0(灰度), compression=0, filter=0, interlace=0
  );
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].concat(
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibStored(raw)),
    chunk('IEND', [])
  );
  return { bytes: png, size: size, scale: scale };
}

/**
 * 生成二维码图片文件，返回 file:// 路径。
 * @param {Array<Array<number>>} grid encodeQr 出来的矩阵
 * @param {string} file 目标路径（.png）
 * @param {number} targetPx 期望像素边长
 * @param {(s:string)=>void} log
 */
export async function writeQrPng(grid, file, targetPx, log) {
  const r = pngFromGrid(grid, targetPx, 2);
  const b64 = base64Bytes(r.bytes);
  const res = sh("printf %s '" + b64 + "' | /bin/base64 -d > '" + file + "'");
  if (log) log('QR png size=' + r.size + ' scale=' + r.scale + ' bytes=' + r.bytes.length + ' ok=' + res.ok);
  return { ok: res.ok, file: file, size: r.size, bytes: r.bytes.length };
}
