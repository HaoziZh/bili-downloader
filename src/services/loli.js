// LoliMedia 的 B 站本地视频索引（不是 SQLite，是 Python json.dumps 风格的 JSON 数组）
//   /userdisk/loli/datas/bili_local_videos.db
// 字段顺序（LoliMedia 自己写出的顺序，必须一致）：
//   author, author_mid, bvid, complete, cover, coverFile, danmaku, dir, name, page, page_title, play, time, title, videoFile
// 要点（真机实测）：
//   - 它按 videoFile 是否存在回收条目：文件不在 → 下次加载把整份文件重写成剩余条目
//   - 外部改标题/追加条目会被采纳（重启宿主后可见）
//   - 分隔符是 ", " 与 ": "（与 JSON.stringify 输出等价，可被 JSON.parse 解析）
import { readText, writeTextAtomic, mkdirp, sh, q } from './shell.js';
import { logWarn } from './storage.js';

export const LOLI_INDEX = '/userdisk/loli/datas/bili_local_videos.db';
export const LOLI_BILI_DIR = '/userdisk/Favorite/bili';

export const FIELDS = [
  'author',
  'author_mid',
  'bvid',
  'complete',
  'cover',
  'coverFile',
  'danmaku',
  'dir',
  'name',
  'page',
  'page_title',
  'play',
  'time',
  'title',
  'videoFile'
];

function pyValue(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return isFinite(v) ? String(v) : '0';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return JSON.stringify(String(v));
}

export function pyDumps(items) {
  const arr = items || [];
  const parts = [];
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i] || {};
    const kv = [];
    for (let k = 0; k < FIELDS.length; k++) {
      const key = FIELDS[k];
      kv.push(JSON.stringify(key) + ': ' + pyValue(it[key]));
    }
    parts.push('{' + kv.join(', ') + '}');
  }
  return '[' + parts.join(', ') + ']';
}

export async function readIndex() {
  const t = await readText(LOLI_INDEX);
  if (!t) return [];
  try {
    const j = JSON.parse(t);
    return Array.isArray(j) ? j : [];
  } catch (e) {
    return [];
  }
}

// 文件名：LoliMedia 的规则 = 分P 标题把 "/" 换成 "_"，去掉 shell 危险字符
export function safeName(s) {
  return String(s == null ? '' : s)
    .replace(/\//g, '_')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[\\:*?"<>|']/g, '_')
    .replace(/^\s+|\s+$/g, '')
    .slice(0, 120) || 'video';
}

export function buildEntry(o) {
  const name = safeName(o.name || o.title || 'video');
  const dir = LOLI_BILI_DIR + '/' + o.bvid;
  return {
    author: String(o.author || ''),
    author_mid: String(o.authorMid || ''),
    bvid: String(o.bvid),
    complete: true,
    cover: String(o.cover || ''),
    coverFile: dir + '/' + name + '.jpg',
    danmaku: Number(o.danmaku) || 0,
    dir: dir,
    name: name,
    page: Number(o.page) || 0,
    page_title: String(o.pageTitle || ''),
    play: Number(o.play) || 0,
    time: Number(o.time) || Date.now(),
    title: String(o.title || ''),
    videoFile: dir + '/' + name + '.mp4'
  };
}

// 追加/更新一条（同 videoFile 视为同一条）
export async function upsertEntry(entry) {
  const list = await readIndex();
  let found = -1;
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].videoFile === entry.videoFile) {
      found = i;
      break;
    }
  }
  if (found >= 0) list[found] = entry;
  else list.unshift(entry); // 2026-11-29：插到列表首位（原来是 push，用户反馈新视频总在最后）
  const text = pyDumps(list);
  const r = writeTextAtomic(LOLI_INDEX, text);
  if (r.ok) return { ok: true, total: list.length, bytes: text.length };
  // 二次核验：mv/spawn 的返回值偶尔骗人（P5 真机踩过：UI 报「写入索引失败」
  // 但 LoliMedia 里明明看得到）。文件里确实有这条就算成功。
  const back = await readText(LOLI_INDEX);
  const hit = back && entry.videoFile && String(back).indexOf(entry.videoFile) >= 0;
  logWarn('upsertEntry r.ok=false 但回读 ' + (hit ? '命中' : '未命中') + ' len=' + String(back || '').length);
  return { ok: !!hit, total: list.length, bytes: text.length, verified: !!hit };
}

// 按文件存在性回收（效果与 LoliMedia 自己加载时一致；避免列表里挂空条目）
export async function pruneMissing() {
  const list = await readIndex();
  const keep = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || !it.videoFile) continue;
    if (sh('/bin/test -f ' + q(it.videoFile)).ok) keep.push(it);
  }
  if (keep.length !== list.length) {
    writeTextAtomic(LOLI_INDEX, pyDumps(keep));
  }
  return { before: list.length, after: keep.length };
}

export function clearIndex() {
  return writeTextAtomic(LOLI_INDEX, '[]');
}

/**
 * 让 LoliMedia 下次被打开时「重新读一遍索引」。
 *
 * 背景（用户实测）：LoliMedia 常驻后台，页面实例被框架缓存，索引只在它自己
 * 启动/刷新时读一次 —— 所以我们写进去的新条目它看不见，要重启宿主才有。
 * 它和自己的宿主是同一个进程（/usr/bin/miniapp 单进程装所有小程序），
 * 所以不能用 kill 宿主（会把自己也杀掉）；框架 global 模块提供
 * restartMiniapp(appid)，正是「桌面」应用用来清后台的那一个。
 */
export const LOLI_APPID = 8001687764241349;

export function restartLoli() {
  // 【勿用】global.restartMiniapp(appid) 在本固件上会把整个宿主进程重启（返回 undefined），
  // 因此下载前「只关 LoliMedia」这条路走不通；能重读索引的只有 reopenLoli()（重启宿主）。
  logWarn("BD loli restart skipped (host-restart is not callable from js)");
  return { ok: false, ret: undefined, err: "disabled" };
}
/**
 * 重启宿主并自动打开 LoliMedia（真机验证的「唯一有效」刷新方式）。
 *
 * 实测结论：global.restartMiniapp(appid) 在本固件上返回 undefined 且无任何效果；
 * LoliMedia 与本应用共用同一个 miniapp 宿主进程，因此没有「只杀对方」的办法。
 * 唯一能让它重新读索引的路径是重启宿主（/usr/bin/miniapp）。
 *
 * 代价是本应用也会一起退出，所以这条命令做成**后台分离进程**：
 *   (kill -9 $(pidof miniapp); sleep 5; miniapp_cli start <loli> apps_bilis) &
 * 宿主要在 ~13s 后由监督进程拉起来，16s 再拉起 LoliMedia 才稳。
 */
export const LOLI_REOPEN_DELAY_S = 5;
export const LOLI_PAGE_NAME = 'apps_bilis';

const REOPEN_SH = '/userdisk/bili_downloader/reopen.sh';

/**
 * 把重启动作写成脚本再交给 setsid 执行。
 * 为什么不用一条内联命令：`(kill ...; sleep ...) &` 从 execShell 里发出去时，
 * 子 shell 是本进程的孩子，宿主一被杀命令就跟着没了（实测执行不到 kill）。
 * 落成 .sh + setsid 之后它与宿主脱钩，宿主被杀也能继续跑完。
 */
export function reopenLoli() {
  const script =
    '#!/bin/sh\n' +
    '/bin/sleep 1\n' +
    'kill -9 $(pidof miniapp)\n' +
    '/bin/sleep ' +
    LOLI_REOPEN_DELAY_S +
    '\n' +
    '/bin/miniapp_cli start ' +
    LOLI_APPID +
    ' ' +
    LOLI_PAGE_NAME +
    '\n';
  try {
    mkdirp('/userdisk/bili_downloader');
    writeTextAtomic(REOPEN_SH, script);
  } catch (e) {
    logWarn('BD reopen script err ' + ((e && e.message) || e));
  }
  const r = sh(
    '/bin/chmod 755 ' + REOPEN_SH + " ; setsid /bin/sh " + REOPEN_SH + ' > /tmp/bd_loli_jump.log 2>&1 &'
  );
  return { ok: r.ok, ms: r.ms };
}
