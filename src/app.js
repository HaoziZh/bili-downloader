import { BasePage } from './base-page.js';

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
  }
}

export default App;