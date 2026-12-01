// 视频下载管线（全部真机验证过的原语拼装）：
//   playurl(签名) → curl 后台双轨下载 → ffmpeg -c copy 合并 → 封面 → 写索引
// 真机实测（BV1YYaS61EsY, 21.11.2026）：
//   execShell 后台 curl 立即返回、17MB 约 6s 下完；ffmpeg 合并 1.2s；
//   /userdisk 可写；LoliMedia 目录 /userdisk/Favorite/bili/<bvid>/ 可写
import { getClient, ensureMixin, MEDIA_UA, MEDIA_REFERER } from './session.js';
import { buildPlayurlQuery, parseDashResponse } from './bili/playurl.js';
import { sh, q, mkdirp, rmrf, statSize, readText, exists } from './shell.js';
import * as loli from './loli.js';
import { putLibrary } from './library.js';
import { logWarn } from './storage.js';

export const APP_DIR = '/userdisk/bili_downloader';

// 断点追踪：每个阶段把「步名 + 时间」写到 /tmp/bd_step.txt（原生 writeFile，不起子进程）
// 卡死时直接 cat 这个文件就知道停在哪一步。
function trace(step) {
  try {
    writeText('/tmp/bd_step.txt', step + ' @' + Date.now());
  } catch (e) {}
}

const tasks = {};

function now() {
  return Date.now();
}

export function getTask(id) {
  return tasks[id] || null;
}

export function isBusy() {
  const ks = Object.keys(tasks);
  for (let i = 0; i < ks.length; i++) {
    const t = tasks[ks[i]];
    if (t && t.phase !== 'done' && t.phase !== 'error') return true;
  }
  return false;
}

function sleep(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

function curlHeaderArgs() {
  return ' -H ' + q('User-Agent: ' + MEDIA_UA) + ' -H ' + q('Referer: ' + MEDIA_REFERER);
}

// HEAD 拿 content-length（失败返回 0，进度条退化成"未知总量"）
async function contentLength(url) {
  const tmp = '/tmp/_dl_head_' + now() + '.txt';
  const cmd = '/bin/curl -sI --max-time 10 --connect-timeout 6 ' + curlHeaderArgs() + ' ' + q(url) + ' > ' + q(tmp) + ' 2>&1';
  const r = sh(cmd);
  if (!r.ok) return 0;
  const t = await readText(tmp);
  rmrf(tmp);
  if (!t) return 0;
  const lines = String(t).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^content-length:\s*(\d+)/i.exec(lines[i]);
    if (m) return parseInt(m[1], 10) || 0;
  }
  return 0;
}

function startCurl(url, out, logPath, rcPath, extra) {
  const cmd =
    '{ /bin/curl -sS --fail --connect-timeout 10 --max-time 1800' +
    (extra || '') +
    curlHeaderArgs() +
    ' -o ' +
    q(out) +
    ' ' +
    q(url) +
    ' ; echo $? > ' +
    q(rcPath) +
    ' ; } > ' +
    q(logPath) +
    ' 2>&1 &';
  return sh(cmd);
}

async function rcOf(rcPath) {
  const t = await readText(rcPath);
  if (t == null) return null;
  const n = parseInt(String(t).trim(), 10);
  return isFinite(n) ? n : null;
}

// 等一个后台 curl 结束：返回 { ok, progress, ms }
async function waitDownload(id, vPath, aPath, vRc, aRc, totalV, totalA, onUpdate, maxMs) {
  const t0 = now();
  while (now() - t0 < (maxMs || 20 * 60 * 1000)) {
    await sleep(700);
    const sv = await statSize(vPath);
    const sa = await statSize(aPath);
    const vs = sv > 0 ? sv : 0;
    const as = sa > 0 ? sa : 0;
    const total = totalV + totalA > 0 ? totalV + totalA : 0;
    const got = vs + as;
    const progress = total > 0 ? Math.min(0.99, got / total) : 0.5;
    const rv = await rcOf(vRc);
    const ra = await rcOf(aRc);
    if (onUpdate) onUpdate({ progress: progress, bytes: got, total: total, vBytes: vs, aBytes: as });
    if (rv !== null && ra !== null) {
      if (rv === 0 && ra === 0) return { ok: true, progress: 1, ms: now() - t0 };
      return { ok: false, err: 'curl rc=' + rv + '/' + ra, ms: now() - t0 };
    }
  }
  return { ok: false, err: '下载超时', ms: now() - t0 };
}

export function newTask(o) {
  const id = String(o.bvid) + '_' + String(o.page || 0) + '_' + String(o.target);
  const t = {
    id: id,
    bvid: o.bvid,
    cid: Number(o.cid) || 0,
    page: Number(o.page) || 0,
    title: o.title || '',
    pageTitle: o.pageTitle || '',
    owner: o.owner || '',
    ownerMid: o.ownerMid || '',
    cover: o.cover || '',
    play: Number(o.play) || 0,
    danmaku: Number(o.danmaku) || 0,
    duration: Number(o.duration) || 0,
    target: o.target === 'loli' ? 'loli' : 'app',
    qn: Number(o.qn) || 80,
    phase: 'idle',
    progress: 0,
    message: '',
    output: '',
    startedAt: now(),
    finishedAt: 0
  };
  tasks[id] = t;
  return t;
}

function set(t, patch) {
  if (!t) return;
  Object.keys(patch).forEach(function (k) {
    t[k] = patch[k];
  });
}

// 主流程；onUpdate(state) 用于界面进度
export async function runTask(t, onUpdate) {
  try {
    set(t, { phase: 'resolve', message: '获取播放地址…', progress: 0.02 });
    if (onUpdate) onUpdate(t);

    const mixin = await ensureMixin();
    if (!mixin) {
      set(t, { phase: 'error', message: '签名密钥获取失败' });
      return t;
    }
    const c = getClient();
    const bq = buildPlayurlQuery({ bvid: t.bvid, cid: t.cid, qn: t.qn, fnval: 16 }, mixin, Math.floor(now() / 1000));
    if (!bq.ok) {
      set(t, { phase: 'error', message: bq.message || '取流参数非法' });
      return t;
    }
    const res = await c.fetchPlayurl(bq.query);
    const pr = parseDashResponse(res, t.qn, true);
    if (!pr.ok) {
      set(t, { phase: 'error', message: '取流失败：' + (pr.message || '未知') });
      return t;
    }
    if (!pr.audioUrl) {
      set(t, { phase: 'error', message: '该稿件没有独立音频流' });
      return t;
    }

    const dir = t.target === 'loli' ? loli.LOLI_BILI_DIR + '/' + t.bvid : APP_DIR + '/' + t.bvid;
    const name = loli.safeName(t.pageTitle || t.title || t.bvid);
    const mp4 = dir + '/' + name + '.mp4';
    const coverFile = dir + '/' + name + '.jpg';
    const vPath = dir + '/.dl_v.m4s';
    const aPath = dir + '/.dl_a.m4s';
    const vRc = dir + '/.dl_v.rc';
    const aRc = dir + '/.dl_a.rc';
    mkdirp(dir);
    rmrf(vRc);
    rmrf(aRc);
    rmrf(vPath);
    rmrf(aPath);

    set(t, { phase: 'probe', message: '探测文件大小…', progress: 0.05 });
    if (onUpdate) onUpdate(t);
    const totalV = await contentLength(pr.videoUrl);
    const totalA = await contentLength(pr.audioUrl);

    set(t, { phase: 'download', message: '下载中…', progress: 0.08 });
    if (onUpdate) onUpdate(t);
    startCurl(pr.videoUrl, vPath, dir + '/.dl_v.log', vRc, '');
    startCurl(pr.audioUrl, aPath, dir + '/.dl_a.log', aRc, '');

    const wd = await waitDownload(t.id, vPath, aPath, vRc, aRc, totalV, totalA, function (st) {
      const p = 0.08 + st.progress * 0.72;
      set(t, { progress: p, message: '下载中… ' + fmtBytes(st.bytes) + '/' + (st.total ? fmtBytes(st.total) : '?') });
      if (onUpdate) onUpdate(t);
    });
    if (!wd.ok) {
      set(t, { phase: 'error', message: wd.err || '下载失败' });
      return t;
    }

    set(t, { phase: 'merge', message: '合并音视频…', progress: 0.85 });
    if (onUpdate) onUpdate(t);
    const ffLog = dir + '/.dl_ff.log';
    const ffRc = dir + '/.dl_ff.rc';
    // P5 的 ffmpeg 是 4.1.3（上游真机是 4.4.1），行为不一定一致 —— 逐级降级尝试。
    const ffAttempts = [
      '-map 0:v:0 -map 1:a:0 -c copy -movflags +faststart',
      '-map 0:v:0 -map 1:a:0 -c copy',
      '-map 0:v:0 -map 1:a:0 -c copy -bsf:a aac_adtstoasc',
      '-map 0:0 -map 1:0 -c copy'
    ];
    let frc = 1;
    for (let ai = 0; ai < ffAttempts.length; ai++) {
      const ff =
        '/bin/ffmpeg -y -hide_banner -loglevel error -i ' +
        q(vPath) + ' -i ' + q(aPath) + ' ' + ffAttempts[ai] + ' ' + q(mp4) +
        ' > ' + q(ffLog) + ' 2>&1; echo $? > ' + q(ffRc);
      sh(ff);
      frc = await rcOf(ffRc);
      const sz = await statSize(mp4);
      if (frc === 0 && sz > 0) {
        logWarn('ffmpeg merge ok attempt=' + ai + ' size=' + sz);
        break;
      }
      rmrf(ffRc);
    }
    const msize = await statSize(mp4);
    if (frc !== 0 || !(msize > 0)) {
      // 诊断：把输入实况留在盘上，别再清理（下次合并失败能直接查）
      const dv = await statSize(vPath);
      const da = await statSize(aPath);
      sh('head -c 32 ' + q(vPath) + ' | od -An -tx1 > ' + q(dir + '/.dl_hex_v.txt') + ' 2>&1');
      sh('head -c 32 ' + q(aPath) + ' | od -An -tx1 > ' + q(dir + '/.dl_hex_a.txt') + ' 2>&1');
      sh('/bin/ls -l ' + q(vPath) + ' ' + q(aPath) + ' > ' + q(dir + '/.dl_ls.txt') + ' 2>&1');
      const log = await readText(ffLog);
      const hexv = await readText(dir + '/.dl_hex_v.txt');
      logWarn('merge fail rc=' + frc + ' vSize=' + dv + ' aSize=' + da +
        ' log=' + String(log || '').slice(0, 200) + ' hexv=' + String(hexv || '').slice(0, 60));
      set(t, { phase: 'error', message: '合并失败：' + (String(log || '').trim().slice(0, 70) || ('rc=' + frc)) });
      if (onUpdate) onUpdate(t);
      return t;
    }

    trace('merge_ok size=' + msize);
    set(t, { phase: 'cover', message: '下载封面…', progress: 0.92 });
    if (onUpdate) onUpdate(t);
    if (t.cover) {
      const cov = t.cover.replace(/^http:\/\//, 'https://');
      startCurl(cov, coverFile, dir + '/.dl_c.log', dir + '/.dl_c.rc', '');
      for (let i = 0; i < 12; i++) {
        await sleep(400);
        const r = await rcOf(dir + '/.dl_c.rc');
        if (r !== null) break;
      }
    }

    trace('cover_ok');
    set(t, { phase: 'index', message: '写入索引…', progress: 0.96 });
    if (onUpdate) onUpdate(t);
    if (t.target === 'loli') {
      // LoliMedia 的 page 是「该稿件已下载的第几个文件」，从 0 开始（真机样本已验证）
      let pageIdx = 0;
      try {
        const old = await loli.readIndex();
        const list = old || [];
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].bvid === t.bvid) pageIdx += 1;
        }
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].videoFile === mp4) {
            pageIdx = Number(list[i].page) || 0;
            break;
          }
        }
      } catch (e) {}
      const entry = loli.buildEntry({
        bvid: t.bvid,
        author: t.owner,
        authorMid: t.ownerMid,
        cover: t.cover,
        danmaku: t.danmaku,
        name: name,
        page: pageIdx,
        pageTitle: t.pageTitle,
        play: t.play,
        time: now(),
        title: t.title
      });
      trace('index_write_start');
      const r = await loli.upsertEntry(entry);
      trace('index_write_done ok=' + r.ok);
      if (!r.ok) {
        set(t, { phase: 'error', message: '写 LoliMedia 索引失败' });
        return t;
      }
    } else {
      await putLibrary({
        bvid: t.bvid,
        cid: t.cid,
        page: t.page,
        pageTitle: t.pageTitle,
        title: t.title,
        owner: t.owner,
        ownerMid: t.ownerMid,
        cover: t.cover,
        coverFile: coverFile,
        file: mp4,
        dir: dir,
        name: name,
        duration: t.duration,
        size: msize,
        play: t.play,
        danmaku: t.danmaku,
        at: now()
      });
    }

    trace('cleanup_start');
    // 收尾清理：合成一条命令（每次 execShell 都是一次 spawn，少一次少一分卡死风险）
    sh(
      'rm -f ' +
        [vPath, aPath, vRc, aRc, dir + '/.dl_v.log', dir + '/.dl_a.log', dir + '/.dl_c.log',
         dir + '/.dl_c.rc', dir + '/.dl_ff.log', dir + '/.dl_ff.rc',
         dir + '/.dl_hex_v.txt', dir + '/.dl_hex_a.txt', dir + '/.dl_ls.txt']
          .map(q)
          .join(' ')
    );

    trace('cleanup_done');
    set(t, {
      phase: 'done',
      progress: 1,
      message: '已保存 ' + fmtBytes(msize),
      output: mp4,
      coverFile: coverFile,
      finishedAt: now()
    });
    if (onUpdate) onUpdate(t);
    return t;
  } catch (e) {
    set(t, { phase: 'error', message: '异常：' + ((e && e.message) || String(e)) });
    if (onUpdate) onUpdate(t);
    return t;
  }
}

export function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + 'M';
  if (v >= 1024) return Math.round(v / 1024) + 'K';
  return v + 'B';
}

// 目标目录里已存在的成品（用于详情页"已下载"状态）
export async function existingOutput(t) {
  const dir = t.target === 'loli' ? loli.LOLI_BILI_DIR + '/' + t.bvid : APP_DIR + '/' + t.bvid;
  const name = loli.safeName(t.pageTitle || t.title || t.bvid);
  const mp4 = dir + '/' + name + '.mp4';
  const sz = await statSize(mp4);
  return sz > 0 ? { path: mp4, size: sz } : null;
}

export { exists };
