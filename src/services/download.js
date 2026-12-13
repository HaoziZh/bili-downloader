// 视频下载管线（全部真机验证过的原语拼装）：
//   playurl(签名) → curl 后台双轨下载 → ffmpeg -c copy 合并 → 封面 → 写索引
// 真机实测（BV1YYaS61EsY, 21.11.2026）：
//   execShell 后台 curl 立即返回、17MB 约 6s 下完；ffmpeg 合并 1.2s；
//   /userdisk 可写；LoliMedia 目录 /userdisk/Favorite/bili/<bvid>/ 可写
import { getClient, ensureMixin, MEDIA_UA, MEDIA_REFERER } from './session.js';
import { buildPlayurlQuery, parseDashResponse, parseHtml5Response } from './bili/playurl.js';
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
// 必须带 -L：B 站 CDN 会用 3xx 跳到真实节点，不跟跳转就 HEAD 到空的 302 头
async function contentLength(url) {
  const tmp = '/tmp/_dl_head_' + now() + '.txt';
  const cmd = '/bin/curl -sIL --max-time 10 --connect-timeout 6 ' + curlHeaderArgs() + ' ' + q(url) + ' > ' + q(tmp) + ' 2>&1';
  const r = sh(cmd);
  if (!r.ok) return 0;
  const t = await readText(tmp);
  rmrf(tmp);
  if (!t) return 0;
  const lines = String(t).split(/\r?\n/);
  let len = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^content-length:\s*(\d+)/i.exec(lines[i]);
    if (m) len = parseInt(m[1], 10) || 0;
  }
  return len;
}

// 后台 curl 拉一条流。
//   -L/--location-trusted：**必须**。CDN 偶发 302 到实际节点，不跟跳转时 curl 会以
//     rc=0 结束但 -o 写出来是个空的跳转页 → ffmpeg 报 "Invalid data found when
//     processing input"。这就是「偶尔下载失败」的来源，症状是 rc 全 0 却合不出来。
//   --retry / --speed-limit：弱网下自愈，卡死在 2KB/s 达 40s 就判死重试。
function startCurl(url, out, logPath, rcPath, extra) {
  const cmd =
    '{ /bin/curl -sS -L --location-trusted --fail --connect-timeout 10 --max-time 1800' +
    ' --retry 2 --retry-delay 1 --speed-limit 2048 --speed-time 40' +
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

// 读文件头，转成 hex + 可读 ASCII（用来判断"下到的到底是什么"）
async function headOf(path, n) {
  const tmp = '/tmp/_dl_h_' + now() + '.hex';
  const r = sh('head -c ' + (n || 64) + ' ' + q(path) + ' | od -An -tx1 > ' + q(tmp) + ' 2>&1');
  if (!r.ok) return { ascii: '' };
  const t = await readText(tmp);
  rmrf(tmp);
  const hex = String(t || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!hex) return { ascii: '' };
  const bytes = hex.split(' ');
  let ascii = '';
  for (let i = 0; i < bytes.length; i++) {
    const v = parseInt(bytes[i], 16);
    ascii += v >= 32 && v < 127 ? String.fromCharCode(v) : '.';
  }
  return { ascii: ascii, hex: hex };
}

// mp4/m4s 头里应出现这些 box 名之一；一个都没有就是错误页 / 空跳转 / 乱码
const MP4_ATOMS = ['ftyp', 'styp', 'moov', 'moof', 'mdat', 'sidx', 'free', 'wide'];

function looksLikeMp4(head) {
  const a = (head && head.ascii) || '';
  if (!a) return false;
  for (let i = 0; i < MP4_ATOMS.length; i++) {
    if (a.indexOf(MP4_ATOMS[i]) >= 0) return true;
  }
  return false;
}

// 下载后校验：非空 + （有 content-length 时）尺寸对得上 + 头像 mp4
// 说明：curl rc=0 不代表拿到了内容 —— 3xx 未跟跳转、CDN 回 200 的错误页都会给 rc=0
// 注意：读不出文件头（某些固件没有 od）时**不拦**，宁可放过也别把所有下载判死。
async function verifyTrack(path, expectBytes, label) {
  const sz = await statSize(path);
  if (!(sz > 0)) return { ok: false, why: label + ' 空文件' };
  if (expectBytes > 0 && Math.abs(sz - expectBytes) > 1024) {
    return { ok: false, why: label + ' 尺寸不符 ' + sz + '/' + expectBytes };
  }
  if (sz < 2048) return { ok: false, why: label + ' 体积异常 ' + sz };
  const h = await headOf(path, 64);
  if (!h.ascii) return { ok: true, size: sz, unverified: true };
  if (!looksLikeMp4(h)) {
    return { ok: false, why: label + ' 头部异常[' + String(h.ascii || '').slice(0, 24) + ']' };
  }
  return { ok: true, size: sz };
}

// 等单条后台 curl 结束
async function waitOne(path, rcPath, total, onUpdate, maxMs) {
  const t0 = now();
  while (now() - t0 < (maxMs || 20 * 60 * 1000)) {
    await sleep(700);
    const sz = await statSize(path);
    const got = sz > 0 ? sz : 0;
    if (onUpdate) onUpdate({ bytes: got, total: total, progress: total > 0 ? Math.min(0.99, got / total) : 0.5 });
    const r = await rcOf(rcPath);
    if (r !== null) return { ok: r === 0, rc: r, ms: now() - t0 };
  }
  return { ok: false, rc: null, err: '下载超时', ms: now() - t0 };
}

// 保底通道：fnval=1 的 html5 单文件（音视频已在同一个 mp4 里，不需要合并）。
// 用在 DASH 双轨反复取不到干净流的时候 —— 画质差一档，但能下下来。
async function progressiveFallback(t, mp4, onUpdate) {
  const mixin = await ensureMixin();
  if (!mixin) return { ok: false, why: '签名密钥获取失败' };
  const c = getClient();
  const qnList = [16, 32];
  let last = '';
  for (let i = 0; i < qnList.length; i++) {
    const bq = buildPlayurlQuery({ bvid: t.bvid, cid: t.cid, qn: qnList[i], fnval: 1 }, mixin, Math.floor(now() / 1000));
    if (!bq.ok) {
      last = bq.message || '取流参数非法';
      continue;
    }
    const res = await c.fetchPlayurl(bq.query);
    const h5 = parseHtml5Response(res);
    if (!h5.ok || !h5.url) {
      last = (h5 && h5.message) || '单文件取流失败';
      continue;
    }
    const rcP = mp4.replace(/\.mp4$/, '') + '.dl_p.rc';
    rmrf(rcP);
    rmrf(mp4);
    const total = await contentLength(h5.url);
    startCurl(h5.url, mp4, mp4.replace(/\.mp4$/, '') + '.dl_p.log', rcP, '');
    const w = await waitOne(mp4, rcP, total, function (st) {
      set(t, { progress: 0.45 + st.progress * 0.45, message: '单文件下载中… ' + fmtBytes(st.bytes) });
      if (onUpdate) onUpdate(t);
    });
    if (!w.ok) {
      last = '单文件下载 rc=' + w.rc;
      continue;
    }
    const v = await verifyTrack(mp4, total, '单文件');
    if (!v.ok) {
      last = v.why;
      continue;
    }
    logWarn('progressive fallback ok qn=' + qnList[i] + ' size=' + v.size);
    return { ok: true, size: v.size, qn: qnList[i] };
  }
  return { ok: false, why: last || '单文件通道不可用' };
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
    const ffLog = dir + '/.dl_ff.log';
    const ffRc = dir + '/.dl_ff.rc';
    // P5 的 ffmpeg 是 4.1.3（上游真机是 4.4.1），行为不一定一致 —— 逐级降级尝试。
    const ffAttempts = [
      '-map 0:v:0 -map 1:a:0 -c copy -movflags +faststart',
      '-map 0:v:0 -map 1:a:0 -c copy',
      '-map 0:v:0 -map 1:a:0 -c copy -bsf:a aac_adtstoasc',
      '-map 0:0 -map 1:0 -c copy'
    ];
    // 同一条流 B 站会给 base + backup 若干候选节点。下到脏流就换节点重来，
    // 全都不行再降级成单文件（fnval=1）——那一路不需要合并，天然绕开这类失败。
    const vList = pr.videoUrls && pr.videoUrls.length ? pr.videoUrls : [pr.videoUrl];
    const aList = pr.audioUrls && pr.audioUrls.length ? pr.audioUrls : [pr.audioUrl];
    const rounds = Math.max(2, Math.min(3, Math.max(vList.length, aList.length)));
    let merged = 0;
    let lastErr = '';
    for (let round = 0; round < rounds && !merged; round++) {
      const vUrl = vList[Math.min(round, vList.length - 1)];
      const aUrl = aList[Math.min(round, aList.length - 1)];
      const suffix = round > 0 ? '（重试 ' + round + '/' + (rounds - 1) + '）' : '';
      rmrf(vRc);
      rmrf(aRc);
      rmrf(vPath);
      rmrf(aPath);
      rmrf(mp4);
      rmrf(ffRc);

      set(t, { phase: 'probe', message: '探测文件大小…' + suffix, progress: 0.05 });
      if (onUpdate) onUpdate(t);
      const totalV = await contentLength(vUrl);
      const totalA = await contentLength(aUrl);

      set(t, { phase: 'download', message: '下载中…' + suffix, progress: 0.08 });
      if (onUpdate) onUpdate(t);
      startCurl(vUrl, vPath, dir + '/.dl_v.log', vRc, '');
      startCurl(aUrl, aPath, dir + '/.dl_a.log', aRc, '');

      const wd = await waitDownload(t.id, vPath, aPath, vRc, aRc, totalV, totalA, function (st) {
        const p = 0.08 + st.progress * 0.72;
        set(t, { progress: p, message: '下载中…' + suffix + ' ' + fmtBytes(st.bytes) + '/' + (st.total ? fmtBytes(st.total) : '?') });
        if (onUpdate) onUpdate(t);
      });
      if (!wd.ok) {
        lastErr = wd.err || '下载失败';
        logWarn('round' + round + ' dl fail: ' + lastErr);
        continue;
      }

      // curl rc=0 也可能下到空跳转页/错误页 —— 校验不过就换节点
      const vv = await verifyTrack(vPath, totalV, '视频');
      const va = await verifyTrack(aPath, totalA, '音频');
      if (!vv.ok || !va.ok) {
        lastErr = (!vv.ok ? vv.why : '') + (!va.ok ? ' ' + va.why : '');
        logWarn('round' + round + ' verify fail: ' + lastErr);
        set(t, { phase: 'download', message: '流内容异常，换节点重试…' + suffix, progress: 0.12 });
        if (onUpdate) onUpdate(t);
        continue;
      }

      set(t, { phase: 'merge', message: '合并音视频…' + suffix, progress: 0.85 });
      if (onUpdate) onUpdate(t);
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
          logWarn('ffmpeg merge ok attempt=' + ai + ' round=' + round + ' size=' + sz);
          merged = sz;
          break;
        }
        rmrf(ffRc);
      }
      if (!merged) {
        const log = await readText(ffLog);
        lastErr = '合并失败：' + (String(log || '').trim().slice(0, 60) || 'rc=' + frc);
        logWarn('round' + round + ' merge fail rc=' + frc + ' log=' + String(log || '').slice(0, 160));
        if (round === rounds - 1) {
          // 最后一轮还失败：把现场留盘，下次直接查
          sh('head -c 32 ' + q(vPath) + ' | od -An -tx1 > ' + q(dir + '/.dl_hex_v.txt') + ' 2>&1');
          sh('head -c 32 ' + q(aPath) + ' | od -An -tx1 > ' + q(dir + '/.dl_hex_a.txt') + ' 2>&1');
          sh('/bin/ls -l ' + q(vPath) + ' ' + q(aPath) + ' > ' + q(dir + '/.dl_ls.txt') + ' 2>&1');
        }
      }
    }

    if (!merged) {
      // 兜底：单文件（画质降一档，但不依赖合并）
      set(t, { phase: 'fallback', message: '改用单文件模式重下…', progress: 0.4 });
      if (onUpdate) onUpdate(t);
      const pf = await progressiveFallback(t, mp4, onUpdate);
      if (!pf.ok) {
        set(t, { phase: 'error', message: '下载失败：' + (lastErr || '') + (pf.why ? ' / ' + pf.why : '') });
        if (onUpdate) onUpdate(t);
        return t;
      }
      merged = pf.size;
    }

    const msize = merged;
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
