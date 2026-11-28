// 轻量缓存：把「上一次成功拿到的接口数据」落到本地存储，断网时兜底显示。
// 只用于展示层（个人主页 / 收藏夹），不参与鉴权。
import { getJson, setJson, logWarn } from './storage.js';

const PREFIX = 'bd_cache_';

export async function getCache(key, fallback) {
  try {
    const v = await getJson(PREFIX + key, null);
    if (v === null || typeof v === 'undefined') return fallback;
    return v;
  } catch (e) {
    logWarn('BD cache read err ' + key + ' ' + ((e && e.message) || e));
    return fallback;
  }
}

export function setCache(key, value) {
  return Promise.resolve(setJson(PREFIX + key, value))
    .then(function () {
      logWarn('BD cache saved ' + key);
      return true;
    })
    .catch(function (e) {
      logWarn('BD cache write err ' + key + ' ' + ((e && e.message) || e));
      return false;
    });
}
