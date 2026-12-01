import { BasePage } from './base-page.js';
import * as penio from 'penio';

const DESIGN_WIDTH = 960;

function viewportWidth() {
  try {
    if (typeof WXEnvironment !== 'undefined' && WXEnvironment && WXEnvironment.deviceWidth > 0) {
      return Number(WXEnvironment.deviceWidth);
    }
  } catch (e) {}
  return DESIGN_WIDTH;
}

class App extends $falcon.App {
  onLaunch(options) {
    super.onLaunch(options);
    const w = viewportWidth();
    this.setViewPort(w);
    $falcon.useDefaultBasePageClass(BasePage);
    console.warn('BD viewport=' + w);
    // P5 自检：penio 没加载成功的话整条下载链路都是死的，这里留一行日志
    try {
      console.warn('BD penio ' + penio.version() + ' sh=' + penio.execShell('true'));
    } catch (e) {
      console.warn('BD penio MISSING: ' + ((e && e.message) || e));
    }
  }
}

export default App;