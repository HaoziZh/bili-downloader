<template>
  <div class="app">
    <div v-if="mode !== 'detail'" class="nav">
      <div class="navBtn" :class="mode === 'browse' ? 'navBtnOn' : 'navBtnOff'" @click="goBrowse">
        <image class="navIco" :src="ic.video" :width="N.ico" :height="N.ico"></image>
      </div>
      <div class="navBtn" :class="mode === 'search' ? 'navBtnOn' : 'navBtnOff'" @click="goSearch">
        <image class="navIco" :src="ic.search" :width="N.ico" :height="N.ico"></image>
      </div>
      <div class="navBtn" :class="mode === 'settings' ? 'navBtnOn' : 'navBtnOff'" @click="goSettings">
        <image class="navIco" :src="ic.gear" :width="N.ico" :height="N.ico"></image>
      </div>
    </div>

    <div class="main" :class="mode === 'detail' ? 'mainFull' : ''">
      <div v-if="mode === 'browse'" class="top">
        <image class="wordmark" :src="ic.wordmark" :width="N.wm" :height="N.wmh"></image>
        <text class="brand">下载</text>
        <div class="tab" @click="setTab('rcmd')">
          <text class="tabTxt" :class="tab === 'rcmd' ? 'tabTxtOn' : ''">推荐</text>
          <div class="tabLine" :class="tab === 'rcmd' ? 'tabLineOn' : 'tabLineOff'"></div>
        </div>
        <div class="tab" @click="setTab('hot')">
          <text class="tabTxt" :class="tab === 'hot' ? 'tabTxtOn' : ''">热搜</text>
          <div class="tabLine" :class="tab === 'hot' ? 'tabLineOn' : 'tabLineOff'"></div>
        </div>
        <div class="grow"></div>
        <div class="ibtn" @click="refreshList">
          <image class="ibtnIco" :src="ic.refresh" :width="N.ico" :height="N.ico"></image>
        </div>
        <div class="ibtn" @click="goMine">
          <image v-if="!me.face" class="ibtnIco" :src="ic.user" :width="N.ico" :height="N.ico"></image>
          <image v-if="me.face" class="avatar" :src="me.face" :width="N.av" :height="N.av"></image>
        </div>
      </div>

      <div v-if="mode === 'search'" class="top">
        <div class="sbox" @click="openSearchInput">
          <text class="sboxTxt">{{ keyword ? keyword : '搜索视频、UP 主' }}</text>
        </div>
        <div class="sbtn" @click="doSearch"><text class="sbtnTxt">搜索</text></div>
        <div class="sbtn2" @click="clearSearch"><text class="sbtn2Txt">清空</text></div>
        <div class="grow"></div>
        <div class="chip" :class="stype === 'video' ? 'chipOn' : ''" @click="setStype('video')"><text class="chipTxt" :class="stype === 'video' ? 'chipTxtOn' : ''">视频</text></div>
        <div class="chip" :class="stype === 'author' ? 'chipOn' : ''" @click="setStype('author')"><text class="chipTxt" :class="stype === 'author' ? 'chipTxtOn' : ''">作者</text></div>
        <div class="chip" :class="stype === 'article' ? 'chipOn' : ''" @click="setStype('article')"><text class="chipTxt" :class="stype === 'article' ? 'chipTxtOn' : ''">图文</text></div>
      </div>

      <div v-if="mode === 'author'" class="top">
        <div class="ibtn" @click="closeAuthor"><image class="ibtnIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
        <text class="aname">{{ author.name }}</text>
        <text class="astat">{{ author.fansText }}</text>
        <div class="grow"></div>
        <text class="astat2">{{ author.videosText }}</text>
      </div>

      <div v-if="mode === 'mine'" class="top">
        <div class="ibtn" @click="closeMine"><image class="ibtnIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
        <text class="aname">{{ mine.name || '我的' }}</text>
        <div class="chip" :class="mtab === 'uploads' ? 'chipOn' : ''" @click="setMtab('uploads')"><text class="chipTxt" :class="mtab === 'uploads' ? 'chipTxtOn' : ''">投稿</text></div>
        <div class="chip" :class="mtab === 'favs' ? 'chipOn' : ''" @click="setMtab('favs')"><text class="chipTxt" :class="mtab === 'favs' ? 'chipTxtOn' : ''">收藏</text></div>
        <div class="chip" :class="mtab === 'downs' ? 'chipOn' : ''" @click="setMtab('downs')"><text class="chipTxt" :class="mtab === 'downs' ? 'chipTxtOn' : ''">下载</text></div>
        <div class="grow"></div>
        <text v-if="offline" class="offtag">离线缓存</text>
        <text class="astat2">{{ msg2 }}</text>
      </div>

      <div v-if="mode === 'settings'" class="top">
        <text class="aname">设置</text>
        <div class="grow"></div>
        <text class="astat2">{{ loginText }}</text>
      </div>

      <div class="body" :class="mode === 'detail' ? 'bodyFull' : ''">

        <div v-if="mode === 'search' && !searched" class="histWrap">
          <div class="histHead">
            <text class="histLabel">搜索历史</text>
            <div class="grow"></div>
            <div v-if="hist.length" class="histClear" @click="clearHist"><text class="histClearTxt">清空</text></div>
          </div>
          <div v-for="h in hist" :key="h" class="histRow" @click="quickSearch(h)">
            <text class="histTxt">{{ h }}</text>
          </div>
          <text v-if="!hist.length" class="emptyTxt">点上面搜索框，输入关键词开始搜索</text>
        </div>

        <div v-if="mode === 'browse' || (mode === 'search' && searched) || (mode === 'detail' && detailFrom === 'search')" class="hwrap">
          <scroller ref="searchRow" class="hrow" scroll-direction="horizontal" show-scrollbar="false" @scroll="onRowScroll">
            <div class="hinner">
              <div v-for="it in rowItems" :key="it.key" class="vcard" :class="it.kind === 'author' ? 'vcardAuthor' : ''" @click="openItem(it)">
                <image v-if="it.kind === 'author'" class="acover" :src="it.face || it.cover" :width="N.acw" :height="N.acw"></image>
                <image v-else class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                <text class="vtitle" :class="it.kind === 'author' ? 'vtCenter' : ''">{{ it.title }}</text>
                <text class="vmeta" :class="it.kind === 'author' ? 'vtCenter' : ''">{{ it.meta }}</text>
              </div>
              <div v-if="mode === 'browse' && rowItems.length > 0" class="morecard" @click="loadMore">
                <div class="moreCircle"><text class="morePlus">+</text></div>
                <text class="moreTxt">{{ moreBusy ? '加载中' : '刷新更多' }}</text>
              </div>
              <text v-if="rowItems.length === 0" class="emptyTxt">{{ emptyText }}</text>
            </div>
          </scroller>
        </div>

        <div v-if="mode === 'author'" class="hwrap">
          <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
            <div class="hinner">
              <div class="acard" @click="openAuthor(author.mid)">
                <image class="acover" :src="author.face" :width="N.acw" :height="N.acw"></image>
                <text class="vtitle">{{ author.name }}</text>
                <text class="vmeta">{{ author.fansText }}</text>
              </div>
              <div v-for="it in rowItems" :key="it.key" class="vcard" @click="openItem(it)">
                <image class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                <text class="vtitle">{{ it.title }}</text>
                <text class="vmeta">{{ it.meta }}</text>
              </div>
            </div>
          </scroller>
        </div>

        <div v-if="mode === 'mine'" class="hwrap">
          <scroller class="hrow" scroll-direction="horizontal" show-scrollbar="false">
            <div class="hinner">
              <div v-for="it in rowItems" :key="it.key" class="vcard" @click="openItem(it)">
                <image class="vcover" :src="it.cover" :width="N.cw" :height="N.ch"></image>
                <text class="vtitle">{{ it.title }}</text>
                <text class="vmeta">{{ it.meta }}</text>
              </div>
              <text v-if="rowItems.length === 0" class="emptyTxt">{{ emptyText }}</text>
            </div>
          </scroller>
        </div>

        <div v-if="mode === 'settings'" class="swrap">
          <div class="srow">
            <text class="slabel">下载清晰度</text>
            <div class="chip" :class="qn === 80 ? 'chipOn' : ''" @click="setQn(80)"><text class="chipTxt" :class="qn === 80 ? 'chipTxtOn' : ''">1080P</text></div>
            <div class="chip" :class="qn === 64 ? 'chipOn' : ''" @click="setQn(64)"><text class="chipTxt" :class="qn === 64 ? 'chipTxtOn' : ''">720P</text></div>
            <div class="chip" :class="qn === 32 ? 'chipOn' : ''" @click="setQn(32)"><text class="chipTxt" :class="qn === 32 ? 'chipTxtOn' : ''">480P</text></div>
          </div>
          <div class="srow">
            <text class="slabel">下载位置</text>
            <text class="stxt">LoliMedia: /userdisk/Favorite/bili</text>
            <text class="stxt">本应用: /userdisk/bili_downloader</text>
          </div>
          <div class="srow">
            <text class="slabel">账号</text>
            <text class="stxt">{{ loginText }}</text>
            <div v-if="!loggedIn" class="chip chipOn" @click="openQr"><text class="chipTxt chipTxtOn">扫码登录</text></div>
            <div v-if="loggedIn" class="chip" @click="doLogout"><text class="chipTxt">退出登录</text></div>
            <div class="chip" @click="reloadLogin"><text class="chipTxt">刷新</text></div>
          </div>
          <div class="srow">
            <text class="slabel">LoliMedia</text>
            <text class="stxt">列表不刷新时点右边重启</text>
            <div class="chip" @click="doReloadLoli"><text class="chipTxt">重启刷新</text></div>
          </div>
        </div>

        <div v-if="mode === 'detail'" class="detail dabs" @click="noopTap">
          <div class="dleft">
            <image class="dcover" resize="cover" :style="{ opacity: 0.55 }" :src="detail.cover" :width="N.dcw" :height="N.dch"></image>
            <div class="dctr">
              <div v-if="!dlDone" class="dbtnMain" @click="startDl('loli')"><text class="dbtnMainTxt">下载到 LoliMedia</text></div>
              <div v-if="!dlDone" class="dbtnSub" @click="startDl('app')"><text class="dbtnSubTxt">下载到应用文件夹</text></div>
              <div v-if="dlDone" class="dbtnMain" @click="openLoli"><text class="dbtnMainTxt">打开 LoliMedia</text></div>
              <div v-if="dlDone" class="dbtnSub" @click="openLoliDir"><text class="dbtnSubTxt">查看下载位置</text></div>
              <div v-if="dlDone && dl && dl.target === 'loli'" class="dbtnReload" @click="doReloadLoli"><text class="dbtnReloadTxt">重启 LoliMedia 刷新列表</text></div>
              <text v-if="dlDone && dl && dl.target === 'loli'" class="dbtnHint">LoliMedia 与本应用同一进程，需重启宿主才能读到新视频（本应用会一起关闭，约 16 秒后自动回到 LoliMedia）</text>
              <div v-if="dl && dl.phase !== 'done'" class="dprog">
                <div class="dprogTrack"><div class="dprogFill" :style="dlFillStyle"></div></div>
                <text class="dprogTxt">{{ dl.message }}</text>
              </div>
            </div>
          </div>

          <div class="dright">
            <div class="dhead">
              <image class="dface" :src="detail.ownerFace" :width="N.fz" :height="N.fz" @click="openAuthor(detail.ownerMid)"></image>
              <div class="dheadTxt">
                <text class="dname">{{ detail.ownerName || '未知 UP 主' }}</text>
                <text class="dmeta">{{ detail.subText }}</text>
              </div>
              <div class="grow"></div>
              <div class="dcmtBtn" @click="openCmt"><text class="dcmtBtnTxt">评论 {{ detail.replyText }}</text></div>
              <div class="dback" @click="closeDetail"><image class="dbackIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
            </div>

            <text class="dtitle">{{ detail.title }}</text>

            <scroller class="dbody" direction="vertical">
              <div class="dbodyInner">
                <text class="seclabel">简介</text>
                <text class="ddesc">{{ detail.desc || '（无简介）' }}</text>

                <div v-if="detail.pages.length > 1">
                  <text class="seclabel">分P · {{ detail.pages.length }}</text>
                  <div v-for="p in detail.pages" :key="p.cid" class="pitem" @click="selectPage(p)">
                    <text class="pitemTxt" :class="p.cid === curCid ? 'pitemOn' : ''">{{ p.label }}</text>
                  </div>
                </div>

                <text class="seclabel">相关推荐</text>
                <div v-for="it in related" :key="it.key" class="relitem" @click="openItem(it)">
                  <image class="relcover" resize="cover" :src="it.cover" :width="N.rcw" :height="N.rch"></image>
                  <div class="relbody">
                    <text class="reltitle">{{ it.title }}</text>
                    <text class="relup">{{ it.up || 'UP 主' }}</text>
                  </div>
                </div>

              </div>
            </scroller>
          </div>

          <div v-if="cmtOpen" class="cmtWrap" @click="noopTap">
            <div class="cmtHead">
              <text class="cmtHeadTxt">评论 · {{ detail.replyText }}</text>
              <div class="grow"></div>
              <div class="dback" @click="closeCmt"><image class="dbackIco" :src="ic.back" :width="N.ico" :height="N.ico"></image></div>
            </div>
            <scroller class="cmtBody" direction="vertical">
              <div class="cmtBodyInner">
                <div v-for="(c, i) in replies" :key="i" class="cmt">
                  <text class="cmtName">{{ c.name }}</text>
                  <text class="cmtTxt">{{ c.text }}</text>
                </div>
                <text v-if="replies.length === 0" class="ddesc">暂无评论</text>
              </div>
            </scroller>
          </div>
        </div>
        <div v-if="qrOpen" class="qrWrap" @click="noopTap">
          <div class="qrCard">
            <div class="qrHead">
              <text class="qrTitle">扫码登录</text>
              <div class="dback" @click="closeQr"><image class="dbackIco" :src="ic.back"></image></div>
            </div>
            <div v-if="qrSegs.length" class="qrCanvas" :style="qrCanvasStyle"><div v-for="(s, si) in qrSegs" :key="si" class="qrSeg" :style="s"></div></div>
            <text class="qrMsg">{{ qrMsg }}</text>
            <text class="qrHint">手机 B 站 App → 我的 → 扫一扫</text>
          </div>
        </div>
      <text v-if="toast" class="toast">{{ toast }}</text>

        <div v-if="mode === 'mine' && mtab === 'favs' && favFolders.length > 0" class="favbar">
          <scroller class="favrow" scroll-direction="horizontal" show-scrollbar="false">
            <div class="favinner">
              <div v-for="f in favFolders" :key="f.id" class="chip favChip" :class="f.id === favId ? 'chipOn' : ''" @click="pickFav(f)">
                <text class="chipTxt" :class="f.id === favId ? 'chipTxtOn' : ''">{{ f.label }}</text>
              </div>
            </div>
          </scroller>
        </div>
      </div>
    </div>
    <div v-if="splash" class="sp" @click="noopTap">
      <image class="spWm" :src="ic.wordmark" :width="N.spWm" :height="N.spWmh"></image>
      <text class="spTitle">视频下载器</text>
      <text class="spNum">{{ spPage + 1 }} / 3</text>
      <text class="spTxt">{{ spText }}</text>
      <div class="spBtn" @click="nextSp"><text class="spBtnTxt">{{ spPage < 2 ? "下一步" : "开始使用" }}</text></div>
    </div>
  </div>
</template>

<script>
import { ensureSession, ensureMixin, getClient, sessionState, applyLogin, logout as sessionLogout } from '../../services/session.js';
import { generateQr, pollQr } from '../../services/login.js';
import { encodeQr } from '../../services/bili/qrcode.js';
import { writeQrPng } from '../../services/qrpng.js';
import { reopenLoli, LOLI_REOPEN_DELAY_S } from '../../services/loli.js';

function withTimeout(p, ms, fallback) {
  return new Promise(function (resolve) {
    let done = false;
    const t = setTimeout(function () {
      if (done) return;
      done = true;
      resolve(fallback);
    }, ms);
    Promise.resolve(p).then(function (v) {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve(v);
    }).catch(function (e) {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve({ ok: false, message: (e && e.message) || String(e) });
    });
  });
}
function fmtDur(sec) {
  const s = Number(sec) || 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}
import { fetchRecommended, fetchPopular, searchBili, formatCount } from '../../services/feed.js';
import { fetchAuthor, fetchAuthorVideos, fmtCount } from '../../services/space.js';
import { fetchMyInfo, fetchMyVideos, fetchFavFolders, fetchFavItems } from '../../services/mine.js';
import { getCache, setCache } from '../../services/cache.js';
import { fetchDetail, fetchRelated, fetchReplies } from '../../services/detail.js';
import { newTask, runTask, fmtBytes, getTask, existingOutput } from '../../services/download.js';
import { getLibrary } from '../../services/library.js';
import { readIndex } from '../../services/loli.js';
import { sh, readText, writeTextAtomic, mkdirp } from '../../services/shell.js';
import { input } from '../../services/input.js';
import { logWarn } from '../../services/storage.js';
import { normalizeImageUrl } from '../../services/imgurl.js';
import icLogo from '../../assets/bili_logo.png';
import icWordmark from '../../assets/bili_wordmark.png';
import icVideo from '../../assets/icons/ic_video.png';
import icSearch from '../../assets/icons/ic_search.png';
import icGear from '../../assets/icons/ic_gear.png';
import icRefresh from '../../assets/icons/ic_refresh.png';
import icBack from '../../assets/icons/ic_back.png';
import icUser from '../../assets/icons/ic_user.png';
import icFolder from '../../assets/icons/ic_folder.png';

const ICO = { wordmark: icWordmark, logo: icLogo, video: icVideo, search: icSearch, gear: icGear, refresh: icRefresh, back: icBack, user: icUser, folder: icFolder };

const LOLI_APPID = '8001687764241349';
const LOLI_PAGE = 'apps_bilis';
const HIST_DIR = '/userdisk/bili_downloader';
const HIST_FILE = '/userdisk/bili_downloader/hist.json';

function envNum(k, def) {
  try {
    if (typeof WXEnvironment !== 'undefined' && WXEnvironment && WXEnvironment[k] > 0) return Number(WXEnvironment[k]);
  } catch (e) {}
  return def;
}

function fileSrc(u) {
  const s = String(u || '');
  if (!s) return '';
  if (/^https?:/i.test(s)) return normalizeImageUrl(s);
  if (s.charAt(0) === '/') return 'file://' + s;
  return s;
}

const SPLASH_DIR = '/userdisk/bili_downloader';
const SPLASH_FILE = '/userdisk/bili_downloader/splash_seen';

function plain(it) {
  return {
    kind: it.kind || 'video',
    key: it.key || (it.kind === 'author' ? 'u:' + it.mid : 'v:' + it.bvid),
    bvid: it.bvid || '',
    cid: Number(it.cid) || 0,
    mid: it.mid || '',
    title: it.title || it.name || '未命名',
    cover: normalizeImageUrl(it.cover || it.face || ''),
    face: normalizeImageUrl(it.face || ''),
    up: it.up || it.name || '',
    upMid: it.upMid || it.mid || '',
    durationSec: Number(it.durationSec) || 0,
    view: Number(it.view) || 0,
    fans: Number(it.fans) || 0,
    desc: it.desc || '',
    meta: ''
  };
}

export default {
  data: function () {
    const sw = envNum('deviceWidth', 960);
    const shh = envNum('deviceHeight', 266);
    return {
      mode: 'browse',
      tab: 'rcmd',
      stype: 'video',
      mtab: 'uploads',
      qn: 80,
      keyword: '',
      toast: '',
      msg2: '',
      emptyText: '加载中…',
      ic: ICO,
      N: {
        ico: Math.round(sw * 0.037),
        nav: Math.round(sw * 0.041),
        logo: Math.round(sw * 0.052),
        wm: Math.round(sw * 0.096),
        wmh: Math.round((sw * 0.096) / 2.134),
        av: Math.round(shh * 0.13),
        fz: Math.round(shh * 0.16),
        cw: Math.round(sw * 0.26),
        ch: Math.round((sw * 0.26 * 9) / 16),
        acw: Math.round(sw * 0.15),
        dcw: Math.round(sw * 0.36),
        dch: Math.round((sw * 0.36 * 9) / 16),
        rcw: Math.round(sw * 0.1),
        rch: Math.round((sw * 0.1 * 9) / 16),
        qr: Math.round(sw * 0.16),
        spWm: Math.round(sw * 0.12),
        spWmh: Math.round((sw * 0.12) / 2.134)
      },
      pageIdx: 0,
      feedPage: 1,
      moreBusy: false,
      pageSize: 3,
      list: [],
      searchList: [],
      author: { mid: '', name: '', face: '', fansText: '', videosText: '' },
      authorItems: [],
      mine: { mid: 0, name: '', face: '' },
      offline: false,
      searched: false,
      hist: [],
      histMax: 10,
      detailFrom: 'browse',
      authorFrom: 'browse',
      tapLock: 0,
      srcMode: 'browse',
      srcAuthor: '',
      rowScrollX: 0,
      cmtOpen: false,
      mineItems: [],
      favFolders: [],
      favId: 0,
      detail: { title: '', cover: '', ownerName: '', ownerFace: '', ownerMid: '', desc: '', pages: [], subText: '', statText: '', replyText: '' },
      related: [],
      replies: [],
      curCid: 0,
      dl: null,
      dlId: '',
      dlDone: false,
      busy: false,
      me: { face: '', mid: 0, name: '' },
      loginText: '未登录',
      loggedIn: false,
      qrOpen: false,
      qrImg: '',
      splash: false,
      spPage: 0,
      spTexts: [
        "左侧三个键：视频 / 搜索 / 设置",
        "点视频进详情，选下载位置后点下载",
        "建议搭配 LoliMedia 一起用：下到 LoliMedia 的视频能直接在它里面播放。它和本应用共用同一个后台进程、页面读的是缓存索引，所以下载完要点「重启刷新」让它重新读取（本应用会一起关闭，约 16 秒后自动回到 LoliMedia）"
      ],
      qrSegs: [],
      qrCanvasStyle: { width: '147px', height: '147px' },
      qrMsg: '',
      qrCode: '',
      qrTimer: null,
      dlJustDone: false,
    };
  },
  computed: {
    spText: function () {
      const arr = this.spTexts || [];
      return arr[this.spPage] || '';
    },
    rowItems: function () {
      const m = this.mode === 'detail' ? this.detailFrom : this.mode;
      if (m === 'search') return this.searchList;
      if (m === 'author') return this.authorItems;
      if (m === 'mine') return this.mineItems;
      return this.list;
    },
    pageTotal: function () {
      const n = this.rowItems.length;
      const size = this.pageSize || 3;
      return Math.max(1, Math.ceil(n / size));
    },
    pageItems: function () {
      const all = this.rowItems;
      const size = this.pageSize;
      const start = this.pageIdx * size;
      return all.slice(start, start + size);
    },
    dlFillStyle: function () {
      const p = this.dl && this.dl.progress ? Math.round(this.dl.progress * 100) : 0;
      return { width: p + '%' };
    }
  },
  mounted: function () {
    logWarn('BD mounted');

  

    this.boot();
    this.checkSplash();



  },
  onShow: function () {
    if (!this.dlId) return;
    this.syncDl();
  },
  beforeDestroy: function () {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
  },
  methods: {
    fmtItem: function (it) {
      const o = plain(it);
      if (o.kind === 'author') {
        o.meta = fmtCount(o.fans || o.view) + ' 粉丝';
        return o;
      }
      o.meta = (o.up || '') + (o.durationSec ? ' · ' + fmtDur(o.durationSec) : '');
      return o;
    },
    boot: async function () {
      if (this.booted) return;
      this.booted = true;
      this.loadDlSettings();
      await this.loadHist();
      logWarn('BD hist n=' + this.hist.length + ' first=' + (this.hist[0] || ''));





      try {
        await ensureSession();
      } catch (e) {}
      this.applySession();
      this.loadList();
    },
    applySession: function () {
      const s = sessionState();
      this.loggedIn = s.isLogin === true;
      this.loginText = s.isLogin
        ? '已登录：' + (s.uname || s.mid) + (s.source === 'loli' ? '（借用 LoliMedia）' : '')
        : '未登录（仅可浏览 480P）';
      this.me = { face: normalizeImageUrl(s.face || ''), mid: s.mid, name: s.uname || '' };
    },
    loadDlSettings: async function () {
      try {
        const r = await $falcon.jsapi.storage.getStorage({ key: 'bd_settings' });
        const t = r && typeof r.data === 'string' ? r.data : '';
        if (t) {
          const j = JSON.parse(t);
          if (j && j.qn) this.qn = Number(j.qn) || 80;
        }
      } catch (e) {}
    },
    saveQn: function () {
      try {
        $falcon.jsapi.storage.setStorage({ key: 'bd_settings', data: JSON.stringify({ qn: this.qn }) });
      } catch (e) {}
    },
    setQn: function (v) {
      this.qn = v;
      this.saveQn();
      this.say('清晰度已设为 ' + (v === 80 ? '1080P' : v === 64 ? '720P' : '480P'));
    },
    say: function (m) {
      const self = this;
      this.toast = m;
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(function () {
        self.toast = '';
      }, 2600);
    },
    goBrowse: function () {
      this.mode = 'browse';
      if (!this.list.length) this.loadList();
    },
    goSearch: function () {
      this.mode = 'search';
    },
    goSettings: function () {
      this.mode = 'settings';
      this.applySession();
    },
    goMine: function () {
      this.mode = 'mine';
      this.mtab = 'uploads';
      this.loadMine();
    },
    closeMine: function () {
      this.mode = 'browse';
    },
    closeAuthor: function () {
      const back = this.srcMode || this.authorFrom || 'browse';
      this.mode = (back === 'author') ? 'browse' : back;
      this.tapLock = Date.now() + 300;
      logWarn('BD author back to ' + this.mode);
    },
    openCmt: function () {
      this.cmtOpen = true;
      logWarn('BD cmt open n=' + this.replies.length);
    },
    closeCmt: function () {
      this.cmtOpen = false;
    },
    closeDetail: function () {
      this.tapLock = Date.now() + 400;
      const back = this.srcMode || this.detailFrom || 'browse';
      logWarn('BD detail back to ' + back + ' (from ' + this.detailFrom + ')');
      this.mode = back;
      this.dlId = '';
      this.dl = null;
      this.dlDone = false;
      this.cmtOpen = false;
    },
    // 搜索历史（落文件 /userdisk/bili_downloader/hist.json，最多 histMax 条，最近一次在最前）
    loadHist: async function () {
      try {
        const t = await readText(HIST_FILE, 3000);
        if (!t) { this.hist = []; return; }
        const arr = JSON.parse(t);
        this.hist = Array.isArray(arr) ? arr.slice(0, this.histMax) : [];
      } catch (e) {
        this.hist = [];
      }
    },
    saveHist: function () {
      try {
        mkdirp(HIST_DIR);
        const self = this;
        writeTextAtomic(HIST_FILE, JSON.stringify(this.hist)).then(function () {}, function () {});
      } catch (e) {}
    },
    pushHist: function (kw) {
      const k = String(kw || '').trim();
      if (!k) return;
      const out = [k];
      this.hist.forEach(function (h) { if (h !== k && out.length < this.histMax) out.push(h); }, this);
      this.hist = out;
      this.saveHist();
    },
    clearHist: function () {
      this.hist = [];
      this.saveHist();
      this.say('已清空搜索历史');
    },
    quickSearch: function (kw) {
      this.keyword = kw;
      this.doSearch();
    },
    onRowScroll: function (e) {
      const o = e && (e.contentOffset || e);
      if (!o) return;
      const x = o.x !== undefined ? o.x : o.left;
      if (x !== undefined && x !== null) this.rowScrollX = Number(x) || 0;
    },
    restoreRowScroll: function () {
      const x = Number(this.rowScrollX) || 0;
      try {
        const el = this.$refs && this.$refs.searchRow;
        if (el && typeof el.scrollTo === 'function') {
          el.scrollTo({ x: x, y: 0 });
          logWarn('BD scroll restore x=' + x + ' ok=true');
        } else {
          logWarn('BD scroll restore x=' + x + ' ok=false el=' + typeof el);
        }
      } catch (e) {
        logWarn('BD scroll restore err ' + ((e && e.message) || e));
      }
    },
    setTab: function (t) {
      if (this.tab === t && this.list.length) return;
      this.tab = t;
      this.loadList();
    },
    setStype: function (t) {
      this.stype = t;
      if (this.keyword) this.doSearch();
    },
    setMtab: function (t) {
      if (this.mtab === t) return;
      this.mtab = t;
      if (t === 'favs' && !this.favFolders.length) this.loadFavs();
      else this.fillMine();
    },
    loadList: async function () {
      const self = this;
      const c = getClient();
      this.emptyText = '加载中…';
      this.pageIdx = 0;
      this.feedPage = 1;
      logWarn('BD list start tab=' + this.tab);
      try {
        let r = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          const p = this.tab === 'rcmd' ? fetchRecommended(c, 1) : fetchPopular(c, 1);
          r = await withTimeout(p, 12000, { ok: false, message: '网络超时，请点刷新' });
          if (r && r.ok && r.items && r.items.length) break;
          if (attempt === 0) logWarn('BD list retry, first=' + (r && (r.message || r.stage)));
        }
        logWarn('BD list resp ok=' + (r && r.ok) + ' n=' + (r && r.items ? r.items.length : -1) + ' msg=' + (r && (r.message || r.stage)));
        if (!r || !r.ok) {
          const mm = String((r && (r.message || r.stage)) || '');
          this.emptyText = (mm.indexOf('JSON') >= 0 || mm.indexOf('超时') >= 0 || mm.indexOf('NET_') >= 0)
            ? '网络不可用，请检查 Wi-Fi 后点刷新'
            : (mm || '加载失败，请点刷新');
          return;
        }
        try {
          this.list = (r.items || []).map(this.fmtItem);
        } catch (me) {
          logWarn('BD map err ' + ((me && me.message) || me));
        }
        this.emptyText = this.list.length ? '' : '没有内容';
        logWarn('BD list ' + this.list.length + ' first=' + (this.list[0] ? this.list[0].title.slice(0, 12) : '-'));
      } catch (e) {
        this.list = [];
        this.emptyText = '网络异常：' + ((e && e.message) || e);
      }
    },
    loadMore: async function () {
      if (this.moreBusy) return;
      const self = this;
      const c = getClient();
      this.moreBusy = true;
      const next = (this.feedPage || 1) + 1;
      logWarn('BD more page=' + next + ' tab=' + this.tab);
      try {
        const p = this.tab === 'rcmd' ? fetchRecommended(c, next) : fetchPopular(c, next);
        const r = await withTimeout(p, 12000, { ok: false, message: '网络超时' });
        logWarn('BD more resp ok=' + (r && r.ok) + ' n=' + (r && r.items ? r.items.length : -1));
        if (r && r.ok && r.items && r.items.length) {
          const seen = {};
          this.list.forEach(function (it) { seen[it.key] = 1; });
          const add = [];
          r.items.forEach(function (it) {
            if (!seen[it.key]) { seen[it.key] = 1; add.push(it); }
          });
          this.list = this.list.concat(add.map(this.fmtItem));
          this.feedPage = next;
          this.say('已追加 ' + add.length + ' 个视频');
        } else {
          this.say((r && (r.message || r.stage)) || '没有更多了');
        }
      } catch (e) {
        logWarn('BD more err ' + ((e && e.message) || e));
        this.say('加载失败');
      }
      this.moreBusy = false;
    },
    shiftPage: function (d) {
      const total = Math.max(1, Math.ceil(this.rowItems.length / this.pageSize));
      let n = this.pageIdx + d;
      if (n < 0) n = 0;
      if (n > total - 1) n = total - 1;
      this.pageIdx = n;
      logWarn('BD page ' + (n + 1) + '/' + total + ' n=' + this.rowItems.length);
    },
    refreshList: function () {
      this.say('刷新中…');
      this.loadList();
    },
    openSearchInput: async function () {
      const r = await input.open({ value: this.keyword, placeholder: '输入关键词', maxlength: 40 });
      if (r && r.confirmed && r.text) {
        this.keyword = r.text;
        this.doSearch();
      } else if (r && r.error) {
        this.say('输入法不可用：' + r.error);
      }
    },
    noopTap: function () {},
    clearSearch: function () {
      this.keyword = '';
      this.searchList = [];
      this.searched = false;
      this.emptyText = '';
      this.pageIdx = 0;
      logWarn('BD search cleared');
    },
    doSearch: async function () {
      if (!this.keyword) {
        this.say('先输入关键词');
        return;
      }
      this.emptyText = '搜索中…';
      this.searchList = [];
      try {
        const mixin = await ensureMixin();
        const r = await searchBili(getClient(), mixin, this.keyword, 1, this.stype);
        if (!r || !r.ok) {
          this.emptyText = (r && (r.message || r.stage)) || '搜索失败';
          return;
        }
        this.searchList = (r.items || []).map(this.fmtItem);
        this.emptyText = this.searchList.length ? '' : '没有结果';
        this.searched = true;
        this.pushHist(this.keyword);
        this.pageIdx = 0;
        logWarn('BD search ' + this.searchList.length + ' kw=' + this.keyword + ' type=' + this.stype);
      } catch (e) {
        this.emptyText = '搜索异常：' + ((e && e.message) || e);
      }
    },
    openItem: function (it) {
      if (Date.now() < (this.tapLock || 0)) { logWarn('BD tap locked'); return; }
      if (it.kind === 'author') {
        this.openAuthor(it.mid);
        return;
      }
      this.openVideo(it.bvid, it.cid);
    },
    openVideo: async function (bvid, cid) {
      if (Date.now() < (this.tapLock || 0)) { logWarn('BD tap locked video'); return; }
      logWarn('BD detail open bvid=' + bvid + ' cid=' + cid);
      if (this.mode !== 'detail') {
        this.detailFrom = this.mode;
        this.srcMode = this.mode;
        this.srcAuthor = (this.mode === 'author' && this.author) ? String(this.author.mid || '') : '';
        logWarn('BD src mode=' + this.srcMode + ' author=' + this.srcAuthor);
      }
      this.mode = 'detail';
      this.dlId = '';
      this.dl = null;
      this.dlDone = false;
      this.dlJustDone = false;
      this.replies = [];
      this.related = [];
      this.detail = { title: '加载中…', cover: '', ownerName: '', ownerFace: '', ownerMid: '', desc: '', pages: [], subText: '', statText: '', replyText: '' };
      try {
        const r = await fetchDetail(bvid);
        if (!r.ok) {
          logWarn('BD detail fail ' + (r.message || ''));
          this.say('详情获取失败：' + (r.message || ''));
          return;
        }
        this.curCid = Number(cid) || r.cid;
        logWarn('BD detail ok title=' + String(r.title).slice(0, 14) + ' pages=' + r.pages.length + ' cid=' + this.curCid);
        const pages = r.pages.map(function (p) {
          return {
            cid: p.cid,
            page: p.page,
            title: p.title,
            duration: p.duration,
            label: 'P' + p.page + ' ' + String(p.title || '').slice(0, 40)
          };
        });
        this.detail = {
          bvid: r.bvid,
          aid: r.aid,
          cid: r.cid,
          title: r.title,
          cover: r.cover,
          ownerName: r.owner.name,
          ownerFace: normalizeImageUrl(r.owner.face),
          ownerMid: r.owner.mid,
          desc: r.desc,
          pages: pages,
          duration: r.duration,
          play: r.stat.view,
          danmaku: r.stat.danmaku,
          subText: formatCount(r.stat.view) + ' 播放 · ' + formatCount(r.stat.danmaku) + ' 弹幕 · ' + pages.length + 'P',
          statText: formatCount(r.stat.view) + '播 · ' + formatCount(r.stat.like) + '赞 · ' + formatCount(r.stat.reply) + '评',
          replyText: formatCount(r.stat.reply)
        };
        const rel = await fetchRelated(bvid);
        if (rel && rel.ok) this.related = (rel.items || []).map(this.fmtItem);
        const rep = await fetchReplies(r.aid, 6);
        if (rep && rep.ok) this.replies = rep.items || [];
        await this.checkExisting();
      } catch (e) {
        logWarn('BD detail err ' + ((e && e.message) || e));
        this.say('详情异常：' + ((e && e.message) || e));
      }
    },
    selectPage: function (p) {
      this.curCid = p.cid;
      this.dlId = '';
      this.dl = null;
      this.dlDone = false;
      this.say('已选 P' + p.page);
      this.checkExisting();
    },
    // 目标目录里已有成品时，把详情页切换成「已下载」状态
    checkExisting: async function () {
      if (!this.detail || !this.detail.bvid) return;
      const p = this.currentPage();
      const base = { bvid: this.detail.bvid, title: this.detail.title, pageTitle: p.title };
      let hit = null;
      try {
        hit = await existingOutput({ target: 'loli', bvid: base.bvid, title: base.title, pageTitle: base.pageTitle });
        if (!hit) hit = await existingOutput({ target: 'app', bvid: base.bvid, title: base.title, pageTitle: base.pageTitle });
      } catch (e) {}
      if (hit) {
        this.dlDone = true;
        this.dl = { phase: 'done', progress: 1, message: '已下载 ' + fmtBytes(hit.size) };
        logWarn('BD detail exists size=' + hit.size);
      }
    },
    openAuthor: async function (mid) {
      const m = String(mid || '');
      if (!m || m === '0') {
        this.say('缺少作者 ID');
        return;
      }
      if (Date.now() < (this.tapLock || 0)) { logWarn('BD tap locked author'); return; }
      if (this.mode === 'author' && String(this.author.mid) === m) { logWarn('BD author same'); return; }
      const from = (this.mode === 'detail') ? 'detail' : (this.mode === 'author' ? (this.authorFrom || 'browse') : (this.mode || 'browse'));
      this.tapLock = Date.now() + 400;
      this.mode = 'author';
      this.authorFrom = from;
      this.author = { mid: m, name: '加载中…', face: '', fansText: '', videosText: '' };
      this.authorItems = [];
      try {
        const a = await fetchAuthor(m);
        if (a && a.ok) {
          this.author = {
            mid: m,
            name: a.name,
            face: normalizeImageUrl(a.face),
            fansText: fmtCount(a.fans) + ' 粉丝',
            videosText: a.archiveCount ? a.archiveCount + ' 个投稿' : ''
          };
        } else {
          this.author = { mid: m, name: '作者信息不可用', face: '', fansText: '', videosText: '' };
        }
        const v = await fetchAuthorVideos(m, 1);
        if (v && v.ok) {
          this.authorItems = (v.items || []).map(this.fmtItem);
          if (!this.author.videosText && v.total) this.author.videosText = v.total + ' 个投稿';
        }
      } catch (e) {
        this.say('作者页异常：' + ((e && e.message) || e));
      }
    },
    loadMine: async function () {
      this.emptyText = '加载中…';
      this.pageIdx = 0;
      this.offline = false;
      try {
        const mi = await fetchMyInfo();
        if (mi && mi.ok) {
          this.mine = { mid: mi.mid, name: mi.name, face: normalizeImageUrl(mi.face) };
          await setCache('mine_info', { mid: mi.mid, name: mi.name, face: mi.face });
          logWarn('BD mine info ok name=' + mi.name + ' mid=' + mi.mid);
        } else {
          // 断网/接口失败：退回上一次成功缓存的账号信息
          const c = await getCache('mine_info', null);
          if (c && (c.mid || c.name)) {
            this.mine = { mid: c.mid || 0, name: c.name || '我的', face: normalizeImageUrl(c.face || '') };
            this.offline = true;
            logWarn('BD mine cache info ' + this.mine.name);
          } else {
            this.say('个人信息不可用：' + ((mi && mi.message) || ''));
          }
        }
        await this.fillMine();
      } catch (e) {
        this.emptyText = '异常：' + ((e && e.message) || e);
      }
    },
    fillMine: async function () {
      const self = this;
      this.emptyText = '加载中…';
      this.pageIdx = 0;
      this.mineItems = [];
      try {
        if (this.mtab === 'uploads') {
          if (!this.mine.mid) {
            this.emptyText = '未登录';
            return;
          }
          const r = await fetchMyVideos(this.mine.mid, 1);
          if (r && r.ok && r.items && r.items.length) {
            this.mineItems = r.items.map(this.fmtItem);
            await setCache('mine_uploads', r.items);
            logWarn('BD mine uploads n=' + this.mineItems.length);
          } else {
            const c = await getCache('mine_uploads', null);
            if (c && c.length) {
              this.mineItems = c.map(this.fmtItem);
              this.offline = true;
              logWarn('BD mine cache uploads n=' + c.length);
            } else {
              this.mineItems = (r && r.ok ? r.items : []).map(this.fmtItem);
            }
          }
          this.emptyText = this.mineItems.length ? '' : '没有投稿';
        } else if (this.mtab === 'favs') {
          if (!this.favFolders.length) {
            await this.loadFavs();
            return;
          }
          const r = await fetchFavItems(this.favId, 1);
          const ck = 'mine_fav_' + this.favId;
          if (r && r.ok && r.items && r.items.length) {
            this.mineItems = r.items.map(this.fmtItem);
            await setCache(ck, r.items);
            logWarn('BD mine fav n=' + this.mineItems.length);
          } else {
            const c = await getCache(ck, null);
            if (c && c.length) {
              this.mineItems = c.map(this.fmtItem);
              this.offline = true;
              logWarn('BD mine cache fav n=' + c.length);
            } else {
              this.mineItems = (r && r.ok ? r.items : []).map(this.fmtItem);
            }
          }
          this.emptyText = this.mineItems.length ? '' : '该收藏夹为空';
        } else {
          const lib = await getLibrary();
          const idx = await readIndex();
          const items = [];
          lib.forEach(function (x) {
            items.push({
              kind: 'video',
              key: 'dl:' + x.file,
              bvid: x.bvid,
              cid: x.cid || 0,
              title: x.title + ' · ' + (x.pageTitle || ''),
              cover: x.cover ? normalizeImageUrl(x.cover) : fileSrc(x.coverFile || ''),
              up: x.owner || '',
              meta: '应用文件夹 · ' + fmtBytes(x.size || 0),
              local: x.file
            });
          });
          idx.forEach(function (x) {
            items.push({
              kind: 'video',
              key: 'll:' + x.videoFile,
              bvid: x.bvid,
              cid: 0,
              title: x.title + ' · ' + (x.page_title || ''),
              cover: x.cover ? normalizeImageUrl(x.cover) : fileSrc(x.coverFile || ''),
              up: x.author || '',
              meta: 'LoliMedia',
              local: x.videoFile
            });
          });
          this.mineItems = items;
          this.emptyText = items.length ? '' : '还没有下载';
        }
      } catch (e) {
        this.emptyText = '异常：' + ((e && e.message) || e);
      }
      logWarn('BD mine done mtab=' + this.mtab + ' n=' + this.mineItems.length + ' offline=' + this.offline);
    },
    loadFavs: async function () {
      try {
        const r = await fetchFavFolders(this.mine.mid || sessionState().mid);
        let folders = (r && r.ok ? r.folders : []) || [];
        if (folders.length) {
          await setCache('mine_favfolders', folders);
          logWarn('BD mine favfolders n=' + folders.length);
        } else {
          const c = await getCache('mine_favfolders', null);
          if (c && c.length) {
            folders = c;
            this.offline = true;
            logWarn('BD mine cache favfolders n=' + c.length);
          }
        }
        this.favFolders = folders.map(function (f) {
          return { id: f.id, count: f.count, label: f.title + ' ' + f.count };
        });
        if (this.favFolders.length) {
          this.favId = this.favFolders[0].id;
          await this.fillMine();
        } else {
          this.emptyText = '没有收藏夹';
        }
      } catch (e) {
        this.emptyText = '收藏夹异常：' + ((e && e.message) || e);
      }
    },
    pickFav: function (f) {
      this.favId = f.id;
      this.fillMine();
    },
    reloadLogin: async function () {
      await ensureSession();
      this.applySession();
      this.say('已刷新');
    },
    nextSp: function () {
      if (this.spPage < 2) {
        this.spPage = this.spPage + 1;
        logWarn('BD splash page=' + this.spPage);
        return;
      }
      this.finishSplash();
    },
    checkSplash: function () {
      const self = this;
      try {
        const r = sh('/bin/test -f ' + SPLASH_FILE);
        if (r.ok) {
          logWarn('BD splash skip (seen)');
          return;
        }
      } catch (e) {
        logWarn('BD splash check err ' + ((e && e.message) || e));
      }
      this.splash = true;
      this.spPage = 0;
      logWarn('BD splash show');
    },
    finishSplash: function () {
      this.splash = false;
      try {
        mkdirp(SPLASH_DIR);
        writeTextAtomic(SPLASH_FILE, '1');
      } catch (e) {
        logWarn('BD splash mark err ' + ((e && e.message) || e));
      }
      logWarn('BD splash done');
    },
    openQr: async function () {
      const self = this;
      this.qrOpen = true;
      this.qrImg = '';
      this.qrSegs = [];
      this.qrMsg = '正在生成二维码…';
      logWarn('BD qr open');
      await this.startQr();
    },
    closeQr: function () {
      this.qrOpen = false;
      if (this.qrTimer) {
        clearTimeout(this.qrTimer);
        this.qrTimer = null;
      }
      this.qrCode = '';
      logWarn('BD qr close');
    },
    startQr: async function () {
      const self = this;
      const g = await generateQr();
      logWarn('BD qr gen ok=' + g.ok + ' ms=' + (g.ms || 0) + ' err=' + (g.message || ''));
      if (!this.qrOpen) return;
      if (!g.ok) {
        this.qrMsg = g.message || '生成失败，请重试';
        return;
      }
      this.qrCode = g.authCode;
      let qr = null;
      try {
        qr = encodeQr(g.url);
      } catch (e1) {
        logWarn('BD qr encode throw ' + ((e1 && e1.message) || e1));
      }
      if (!qr || !qr.ok) {
        this.qrMsg = '二维码编码失败，请关闭重试';
        logWarn('BD qr encode fail url.len=' + String(g.url || '').length);
        return;
      }
      // 用 div 点阵画二维码：设备上 <image> 读不到 /userdisk 下的 png（文件在、图片不显示），
      // 而 Weex 的绝对定位盒模型是可靠的。45 阶 QR 的暗段 run 约 400~600 个，渲染没问题。
      const cellPx = 3;
      const quiet = 2;
      const nQr = qr.grid.length;
      const pxQr = (nQr + quiet * 2) * cellPx;
      const segs = [];
      for (let yy = 0; yy < nQr; yy++) {
        let xx = 0;
        while (xx < nQr) {
          if (!qr.grid[yy][xx]) {
            xx++;
            continue;
          }
          let len = 1;
          while (xx + len < nQr && qr.grid[yy][xx + len]) len++;
          segs.push({
            left: (xx + quiet) * cellPx,
            top: (yy + quiet) * cellPx,
            width: len * cellPx,
            height: cellPx,
            backgroundColor: '#000000'
          });
          xx += len;
        }
      }
      this.qrSegs = segs;
      this.qrCanvasStyle = { width: pxQr, height: pxQr };
      this.qrImg = 'div';
      this.qrMsg = '等待扫码…';
      logWarn('BD qr draw n=' + nQr + ' px=' + pxQr + ' segs=' + segs.length);
      this.pollQrOnce(0);
    },
    pollQrOnce: function (round) {
      const self = this;
      if (!this.qrOpen || !this.qrCode) return;
      if (round > 85) {
        this.qrMsg = '二维码已过期，请关闭后重试';
        return;
      }
      const code = this.qrCode;
      this.qrTimer = setTimeout(async function () {
        if (!self.qrOpen || self.qrCode !== code) return;
        const r = await pollQr(code);
        if (!self.qrOpen) return;
        logWarn('BD qr poll round=' + round + ' state=' + r.state);
        if (r.state === 'ok') {
          const st = await applyLogin(r.cookies, { mid: r.mid });
          self.applySession();
          if (!sessionState().uname) {
            const nav = await getClient().request('/x/web-interface/nav', null, { acceptCodes: [-101] });
            if (nav && nav.ok && nav.data) {
              applyLogin(r.cookies, { mid: nav.data.mid, uname: nav.data.uname, face: nav.data.face });
              self.applySession();
            }
          }
          self.qrMsg = '登录成功：' + (sessionState().uname || sessionState().mid);
          self.say('登录成功');
          logWarn('BD qr success uname=' + sessionState().uname + ' mid=' + sessionState().mid);
          setTimeout(function () {
            self.closeQr();
          }, 1200);
          return;
        }
        if (r.state === 'scanned') self.qrMsg = '已扫码，请在手机上确认';
        else if (r.state === 'expired') {
          self.qrMsg = '二维码已失效，请重新生成';
          return;
        } else if (r.state === 'error') self.qrMsg = r.message || '轮询失败，重试中…';
        else self.qrMsg = '等待扫码…';
        self.pollQrOnce(round + 1);
      }, 2000);
      if (round === 0) logWarn('BD qr poll start');
    },
    doReloadLoli: function () {
      const r = reopenLoli();
      logWarn('BD loli manual reopen ok=' + r.ok);
      this.say('正在重启 LoliMedia（约 ' + LOLI_REOPEN_DELAY_S + ' 秒后自动打开）');
    },
    doLogout: async function () {
      await sessionLogout();
      this.applySession();
      this.list = [];
      this.mineItems = [];
      this.say(sessionState().isLogin ? '已退出，当前仍借用 LoliMedia 登录态' : '已退出登录');
      logWarn('BD logout done isLogin=' + sessionState().isLogin + ' src=' + sessionState().source);
    },
    currentPage: function () {
      const pages = this.detail.pages || [];
      for (let i = 0; i < pages.length; i++) {
        if (pages[i].cid === this.curCid) return pages[i];
      }
      return pages[0] || { page: 1, title: this.detail.title, cid: this.detail.cid };
    },
    startDl: async function (target) {
      if (this.busy) {
        this.say('已有下载在进行');
        return;
      }
      const p = this.currentPage();
      const t = newTask({
        bvid: this.detail.bvid,
        cid: this.curCid || this.detail.cid,
        page: p.page,
        title: this.detail.title,
        pageTitle: p.title,
        owner: this.detail.ownerName,
        ownerMid: this.detail.ownerMid,
        cover: this.detail.cover,
        duration: this.detail.duration,
        play: this.detail.play || 0,
        danmaku: this.detail.danmaku || 0,
        qn: this.qn,
        target: target
      });
      this.dlId = t.id;
      this.busy = true;
      this.dl = { phase: 'start', progress: 0.01, message: '开始…' };
      const self = this;
      const done = await runTask(t, function (s) {
        self.dl = { phase: s.phase, progress: s.progress, message: s.message };
      });
      this.busy = false;
      if (done && done.phase === 'done') {
        this.dlDone = true;
        this.say(done.message || '下载完成');
      } else {
        this.say((done && done.message) || '下载失败');
      }
    },
    syncDl: function () {
      if (!this.dlId) return;
      const t = getTask(this.dlId);
      if (t) {
        this.dl = { phase: t.phase, progress: t.progress, message: t.message, target: t.target };
        if (t.phase === 'done') {
          if (!this.dlDone) {
            this.dlDone = true;
            this.dlJustDone = true;
            logWarn('BD dl done target=' + t.target + ' justDone=1');
          }
        }
      }
    },
    openLoli: function () {
      // 刚下载进 LoliMedia 时它自己的页面是缓存的（同一宿主进程，读不到新索引），
      // 只有重启宿主才能让它重读；这条命令是后台分离进程，会连我们一起退出。
      if (this.dlJustDone && this.dl && this.dl.target === 'loli') {
        const r = reopenLoli();
        logWarn('BD loli reopen ok=' + r.ok + ' delay=' + LOLI_REOPEN_DELAY_S + 's');
        this.say('正在重启 LoliMedia（约 ' + LOLI_REOPEN_DELAY_S + ' 秒后自动打开）');
        return;
      }
      // 普通跳转走框架导航器：execShell 里调 miniapp_cli 会和框架互相等死（实测卡住）
      const nav = (typeof $falcon !== 'undefined' && $falcon && ($falcon.__NAVIGATOR || $falcon)) || null;
      if (!nav || typeof nav.navToApp !== 'function') {
        logWarn('BD loli navToApp missing');
        this.say('请从桌面进入 LoliMedia');
        return;
      }
      let ok = false;
      let err = '';
      try {
        nav.navToApp(LOLI_APPID, LOLI_PAGE);
        ok = true;
      } catch (e) {
        err = (e && e.message) || String(e);
        try {
          nav.navToApp({ appid: LOLI_APPID, page: LOLI_PAGE });
          ok = true;
          err = '';
        } catch (e2) {
          err = err + ' | ' + ((e2 && e2.message) || String(e2));
        }
      }
      logWarn('BD loli navToApp ok=' + ok + (err ? ' err=' + err : ''));
      this.say(ok ? '正在打开 LoliMedia…' : '请从桌面进入 LoliMedia');
    },
    openLoliDir: function () {
      this.say('下载目录：/userdisk/Favorite/bili');
    }
  }
};
</script>

<style scoped>
.app {
  flex-direction: row;
  width: 100vw;
  height: 100vh;
  background-color: #000000;
}

.nav {
  width: 8vw;
  height: 100vh;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding-top: 4vh;
  padding-bottom: 4vh;
  background-color: #000000;
}

.navBtn {
  width: 6.2vw;
  height: 6.2vw;
  border-radius: 1.55vw;
  justify-content: center;
  align-items: center;
}

.navBtnOn {
  background-color: #FB7299;
}

.navBtnOff {
  background-color: #26282E;
}

.navIco {
  width: 2.95vw;
  height: 2.95vw;
}

.main {
  width: 92vw;
  height: 100vh;
  flex-direction: column;
  background-color: #000000;
}

.top {
  height: 22vh;
  flex-direction: row;
  align-items: center;
  padding-left: 1.2vw;
  padding-right: 1.2vw;
  background-color: #000000;
}

.body {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: column;
  padding-left: 1.2vw;
  padding-right: 1.2vw;
}

.wordmark {
  width: 9.6vw;
  height: 4.5vw;
}

.brand {
  font-size: 2.9vw;
  font-weight: 600;
  color: #FFFFFF;
  margin-left: 1vw;
  margin-right: 2.2vw;
}

.grow {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
}

.tab {
  flex-direction: column;
  justify-content: center;
  align-items: center;
  margin-right: 1.8vw;
}

.tabTxt {
  font-size: 2.2vw;
  color: #9AA0A8;
}

.tabTxtOn {
  color: #FB7299;
}

.tabLine {
  width: 3.2vw;
  height: 0.9vh;
  border-radius: 0.45vh;
  margin-top: 0.7vh;
}

.tabLineOn {
  background-color: #FB7299;
}

.tabLineOff {
  background-color: #000000;
}

.ibtn {
  width: 6vw;
  height: 100%;
  justify-content: center;
  align-items: center;
}

.ibtnIco {
  width: 3.4vw;
  height: 3.4vw;
}

.avatar {
  width: 4.6vw;
  height: 4.6vw;
  border-radius: 2.3vw;
}

.pbar {
  height: 15vh;
  flex-direction: row;
  align-items: center;
  justify-content: center;
}

.pgbtn {
  width: 11vw;
  height: 14vh;
  border-radius: 1.2vw;
  background-color: #26282E;
  justify-content: center;
  align-items: center;
}

.pgTxt {
  font-size: 1.85vw;
  color: #FFFFFF;
}

.pgInfo {
  width: 12vw;
  font-size: 1.8vw;
  color: #9AA0A8;
  text-align: center;
}

.sbox {
  width: 36vw;
  height: 16vh;
  background-color: #1C1E22;
  border-radius: 1.2vw;
  justify-content: center;
  padding-left: 1.4vw;
}

.sboxTxt {
  font-size: 1.9vw;
  color: #8A929E;
}

.sbtn {
  width: 8.6vw;
  height: 16vh;
  background-color: #FB7299;
  border-radius: 1.2vw;
  justify-content: center;
  align-items: center;
  margin-left: 1vw;
}

.sbtnTxt {
  font-size: 2vw;
  color: #FFFFFF;
}

.sbtn2 {
  width: 8.6vw;
  height: 16vh;
  background-color: #26282E;
  border-radius: 1.2vw;
  justify-content: center;
  align-items: center;
  margin-left: 1vw;
}

.sbtn2Txt {
  font-size: 1.9vw;
  color: #E9ECF0;
}

.chip {
  height: 14vh;
  background-color: #1C1E22;
  border-radius: 1.2vw;
  justify-content: center;
  align-items: center;
  padding-left: 1.3vw;
  padding-right: 1.3vw;
  margin-left: 1vw;
}

.chipOn {
  background-color: #FB7299;
}

.chipTxt {
  font-size: 1.85vw;
  color: #9AA0A8;
}

.chipTxtOn {
  color: #FFFFFF;
}

.aname {
  font-size: 2.3vw;
  color: #FFFFFF;
  margin-left: 1vw;
  margin-right: 1.4vw;
}

.astat {
  font-size: 1.8vw;
  color: #9AA0A8;
  margin-right: 1.4vw;
}

.astat2 {
  font-size: 1.75vw;
  color: #9AA0A8;
}

.offtag {
  font-size: 1.7vw;
  color: #FFB74D;
  border-width: 1px;
  border-style: solid;
  border-color: #4A3B22;
  border-radius: 1vw;
  padding-left: 0.7vw;
  padding-right: 0.7vw;
  padding-top: 0.3vh;
  padding-bottom: 0.3vh;
  margin-right: 1vw;
}

.hwrap {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: column;
  justify-content: flex-start;
}

.hrow {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: row;
}

.hinner {
  flex-direction: row;
  align-items: flex-start;
  padding-left: 1.2vw;
  padding-right: 1.2vw;
}

.vcard {
  width: 26vw;
  margin-right: 1.6vw;
  flex-direction: column;
}

.vcover {
  width: 26vw;
  height: 14.63vw;
  border-radius: 1.4vw;
  background-color: #1C1E22;
}

.vtitle {
  font-size: 1.6vw;
  color: #E9ECF0;
  lines: 2;
  text-overflow: ellipsis;
  margin-top: 0.9vh;
}

.vmeta {
  font-size: 1.4vw;
  color: #8A929E;
  lines: 1;
  text-overflow: ellipsis;
  margin-top: 0.4vh;
}

.morecard {
  width: 26vw;
  height: 14.63vw;
  border-radius: 1.4vw;
  background-color: #17191D;
  border-width: 1px;
  border-style: solid;
  border-color: #2A2F38;
  justify-content: center;
  align-items: center;
  flex-direction: column;
}

.moreCircle {
  width: 6.2vw;
  height: 6.2vw;
  border-radius: 3.1vw;
  background-color: #FB7299;
  justify-content: center;
  align-items: center;
  margin-bottom: 1.4vh;
}

.morePlus {
  font-size: 4vw;
  color: #FFFFFF;
}

.moreTxt {
  font-size: 1.7vw;
  color: #C9CED6;
}

.emptyTxt {
  font-size: 1.9vw;
  color: #8A929E;
  margin-top: 2vh;
  margin-left: 1vw;
}

.histWrap {
  flex-direction: column;
  width: 100vw;
  padding-top: 1.4vh;
  padding-left: 1.6vw;
  padding-right: 1.6vw;
}

.histHead {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  margin-bottom: 0.9vh;
}

.histLabel {
  font-size: 1.9vw;
  color: #8A929E;
}

.histClear {
  height: 12vh;
  padding-left: 1.4vw;
  padding-right: 1.4vw;
  justify-content: center;
  align-items: center;
  border-radius: 1.2vw;
  background-color: #1C1E22;
}

.histClearTxt {
  font-size: 1.7vw;
  color: #C9CED6;
}

.histRow {
  height: 12vh;
  flex-direction: row;
  align-items: center;
  border-bottom-width: 1px;
  border-bottom-style: solid;
  border-bottom-color: #1E2024;
}

.histTxt {
  font-size: 1.9vw;
  color: #E9ECF0;
}

.vcardAuthor {
  align-items: center;
}

.vtCenter {
  text-align: center;
}

.acard {
  width: 16vw;
  margin-right: 1.6vw;
  flex-direction: column;
  align-items: center;
}

.acover {
  width: 15vw;
  height: 15vw;
  border-radius: 7.5vw;
  background-color: #1C1E22;
}

.swrap {
  flex-direction: column;
  padding-top: 1vh;
}

.srow {
  flex-direction: row;
  align-items: center;
  height: 9vh;
}

.slabel {
  width: 15vw;
  font-size: 1.9vw;
  color: #E9ECF0;
}

.stxt {
  font-size: 1.7vw;
  color: #8A929E;
  margin-right: 1.6vw;
}

.detail {
  flex-direction: row;
  width: 100%;
  height: 100%;
}

.dabs {
  position: absolute;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  background-color: #0F1114;
}

.mainFull {
  width: 100vw;
}

.bodyFull {
  padding-left: 0;
  padding-right: 0;
}

.dleft {
  width: 42vw;
  height: 100%;
}

.dcover {
  width: 42vw;
  height: 100vh;
  background-color: #14161A;
}

.dctr {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

.dbtnMain {
  width: 32vw;
  height: 15vh;
  border-radius: 7.5vh;
  background-color: #FB7299;
  justify-content: center;
  align-items: center;
  margin-bottom: 3.2vh;
}

.dbtnMainTxt {
  font-size: 2.1vw;
  font-weight: 600;
  color: #FFFFFF;
}

.dbtnSub {
  width: 32vw;
  height: 15vh;
  border-radius: 7.5vh;
  background-color: #26282E;
  border-width: 1px;
  border-style: solid;
  border-color: #FB7299;
  justify-content: center;
  align-items: center;
  margin-bottom: 3.2vh;
}

.dbtnSubTxt {
  font-size: 2.05vw;
  color: #FFD9E2;
}

.dbtnReload {
  width: 32vw;
  height: 13vh;
  border-radius: 6.5vh;
  background-color: #2E2230;
  border-width: 1px;
  border-style: solid;
  border-color: #8A5A6E;
  justify-content: center;
  align-items: center;
  margin-bottom: 1.6vh;
}

.dbtnReloadTxt {
  font-size: 1.9vw;
  color: #FFD9E2;
}

.dbtnHint {
  width: 34vw;
  font-size: 1.45vw;
  line-height: 6.8vh;
  color: #9AA0A8;
  text-align: center;
  margin-bottom: 1.2vh;
}

.dprog {
  flex-direction: column;
  align-items: center;
  margin-top: 0.6vh;
}

.dprogTrack {
  width: 32vw;
  height: 3vh;
  background-color: #2A2F38;
  border-radius: 1.5vh;
}

.dprogFill {
  height: 3vh;
  background-color: #FB7299;
  border-radius: 1.5vh;
}

.dprogTxt {
  font-size: 1.8vw;
  color: #FFFFFF;
  margin-top: 0.9vh;
}

.dright {
  width: 58vw;
  height: 100%;
  flex-direction: column;
  padding-top: 1vh;
}

.dhead {
  height: 18vh;
  flex-direction: row;
  align-items: center;
  margin-left: 1.4vw;
  margin-right: 1.2vw;
}

.dface {
  width: 4.6vw;
  height: 4.6vw;
  border-radius: 2.3vw;
  margin-right: 1vw;
  background-color: #1C1E22;
}

.dheadTxt {
  flex-direction: column;
}

.dname {
  font-size: 2.2vw;
  color: #FFFFFF;
}

.dmeta {
  font-size: 1.75vw;
  color: #8A929E;
  margin-top: 0.4vh;
}

.dback {
  width: 4.4vw;
  height: 4.4vw;
  border-radius: 2.2vw;
  background-color: #26282E;
  justify-content: center;
  align-items: center;
}

.dbackIco {
  width: 2.3vw;
  height: 2.3vw;
}

.dcmtBtn {
  height: 13vh;
  padding-left: 1.6vw;
  padding-right: 1.6vw;
  border-radius: 6.5vh;
  background-color: #26282E;
  justify-content: center;
  align-items: center;
  margin-right: 1vw;
}

.dcmtBtnTxt {
  font-size: 1.85vw;
  color: #FFFFFF;
}

.cmtWrap {
  position: absolute;
  left: 46vw;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: #0F1114;
  border-left-width: 1px;
  border-left-style: solid;
  border-left-color: #2A2F38;
  flex-direction: column;
  padding-top: 1vh;
  padding-left: 1.4vw;
  padding-right: 1.4vw;
}

.cmtHead {
  height: 19vh;
  flex-direction: row;
  align-items: center;
}

.cmtHeadTxt {
  font-size: 2vw;
  font-weight: 600;
  color: #FB7299;
}

.cmtBody {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
}

.cmtBodyInner {
  flex-direction: column;
  padding-bottom: 2vh;
}

.dtitle {
  font-size: 2vw;
  color: #FFFFFF;
  lines: 3;
  text-overflow: ellipsis;
  margin-top: 0.6vh;
  margin-left: 1.4vw;
  margin-right: 1.2vw;
}

.dbody {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  margin-top: 0.8vh;
  margin-left: 1.4vw;
  margin-right: 1.2vw;
}

.dbodyInner {
  flex-direction: column;
  padding-bottom: 2vh;
}

.seclabel {
  font-size: 1.95vw;
  font-weight: 600;
  color: #FB7299;
  margin-top: 1.8vh;
  margin-bottom: 1vh;
}

.ddesc {
  font-size: 1.95vw;
  color: #C8CDD4;
  line-height: 9.4vh;
}

.pitem {
  height: 20vh;
  justify-content: center;
  background-color: #17191E;
  border-radius: 1vw;
  margin-bottom: 1vh;
  padding-left: 1.6vw;
  padding-right: 1.6vw;
}

.pitemTxt {
  font-size: 1.9vw;
  color: #C8CDD4;
  lines: 2;
}

.pitemOn {
  color: #FB7299;
}

.relitem {
  flex-direction: row;
  align-items: flex-start;
  margin-bottom: 3.2vh;
}

.relcover {
  width: 13vw;
  height: 7.31vw;
  border-radius: 0.9vw;
  background-color: #1C1E22;
}

.relbody {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
  flex-direction: column;
  margin-left: 1.2vw;
}

.reltitle {
  font-size: 1.9vw;
  color: #E9ECF0;
  lines: 2;
  text-overflow: ellipsis;
}

.relup {
  font-size: 1.55vw;
  color: #8A929E;
  margin-top: 0.5vh;
}

.cmt {
  flex-direction: column;
  margin-bottom: 1.6vh;
}

.cmtName {
  font-size: 1.85vw;
  color: #FB7299;
}

.cmtTxt {
  font-size: 1.9vw;
  color: #D3D8DE;
  line-height: 9.4vh;
}

.favbar {
  height: 8vh;
  flex-direction: row;
}

.favrow {
  flex-grow: 1;
  flex-shrink: 1;
  flex-basis: 0px;
}

.favinner {
  flex-direction: row;
  align-items: center;
  padding-left: 0.4vw;
  padding-right: 0.4vw;
}

.favChip {
  margin-right: 0.9vw;
}

.qrWrap {
  position: absolute;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  background-color: rgba(0, 0, 0, 0.9);
  align-items: center;
  justify-content: center;
}

.qrCard {
  flex-direction: column;
  align-items: center;
  background-color: #14161A;
  border-radius: 1.6vw;
  padding-top: 1.4vh;
  padding-bottom: 1.4vh;
  padding-left: 1.8vw;
  padding-right: 1.8vw;
  border-width: 1px;
  border-color: #2A2F38;
}

.qrHead {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  width: 17vw;
}

.qrTitle {
  font-size: 1.9vw;
  color: #F1F2F4;
}

.qrCanvas {
  background-color: #FFFFFF;
  margin-top: 1.2vh;
  margin-bottom: 1.2vh;
  position: relative;
}

.qrSeg {
  position: absolute;
}

.sp {
  position: absolute;
  left: 0;
  top: 0;
  width: 100vw;
  height: 100vh;
  background-color: #0A0A0C;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.spWm {
  margin-bottom: 1.2vh;
}

.spTitle {
  font-size: 2.1vw;
  color: #F1F2F4;
  margin-bottom: 2vh;
}

.spRow {
  flex-direction: row;
  align-items: center;
  margin-bottom: 1.4vh;
}

.spDot {
  width: 3.4vw;
  height: 3.4vw;
  border-radius: 1.7vw;
  background-color: #FB7299;
  color: #FFFFFF;
  font-size: 1.6vw;
  text-align: center;
  line-height: 3.4vw;
  margin-right: 1.4vw;
}

.spNum {
  font-size: 1.55vw;
  color: #FB7299;
  margin-bottom: 1.4vh;
}

.spTxt {
  width: 74vw;
  font-size: 1.9vw;
  line-height: 9vh;
  color: #D7DBE1;
  text-align: center;
  margin-bottom: 3vh;
}

.spHint {
  font-size: 1.6vw;
  color: #8A929E;
  margin-top: 0.6vh;
  margin-bottom: 2vh;
}

.spBtn {
  width: 30vw;
  height: 15vh;
  border-radius: 7.5vh;
  background-color: #FB7299;
  justify-content: center;
  align-items: center;
}

.spBtnTxt {
  font-size: 2.1vw;
  color: #FFFFFF;
}

.qrImg {
  margin-top: 0.8vh;
  background-color: #FFFFFF;
}

.qrMsg {
  font-size: 1.6vw;
  color: #FB7299;
  margin-top: 0.8vh;
}

.qrHint {
  font-size: 1.35vw;
  color: #9AA0A8;
  margin-top: 0.4vh;
}

.toast {
  position: absolute;
  bottom: 3vh;
  left: 36vw;
  font-size: 1.7vw;
  color: #FFFFFF;
  background-color: #333333;
  border-radius: 1vw;
  padding-top: 0.6vh;
  padding-bottom: 0.6vh;
  padding-left: 1vw;
  padding-right: 1vw;
}
</style>
