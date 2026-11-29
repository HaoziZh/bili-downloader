import BlankComponent from './blank.vue';
import { BasePage } from '../../base-page.js';

class PageBlank extends BasePage {
  onLoad(options) {
    super.onLoad(options);
    this.setRootComponent(BlankComponent);
  }
}

export default PageBlank;
