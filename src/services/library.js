// 「下载到应用文件夹」的本地索引：/userdisk/bili_downloader/index.json
// 与 LoliMedia 的索引分开维护（我们自己的字段，供个人主页展示）
import { readText, writeTextAtomic, mkdirp, rmrf } from './shell.js';

export const APP_DIR = '/userdisk/bili_downloader';
export const APP_INDEX = APP_DIR + '/index.json';

export async function getLibrary() {
  const t = await readText(APP_INDEX);
  if (!t) return [];
  try {
    const j = JSON.parse(t);
    return Array.isArray(j) ? j : [];
  } catch (e) {
    return [];
  }
}

async function writeAll(list) {
  mkdirp(APP_DIR);
  return writeTextAtomic(APP_INDEX, JSON.stringify(list, null, 0));
}

export async function putLibrary(entry) {
  const list = await getLibrary();
  let found = -1;
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].file === entry.file) {
      found = i;
      break;
    }
  }
  if (found >= 0) list[found] = entry;
  else list.unshift(entry);
  return writeAll(list);
}

export async function removeLibrary(file) {
  const list = await getLibrary();
  const keep = list.filter(function (x) {
    return x && x.file !== file;
  });
  const x = list.find(function (it) {
    return it && it.file === file;
  });
  if (x && x.dir) rmrf(x.dir);
  return writeAll(keep);
}
