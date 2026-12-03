import { getBrowserApi } from '../lib/browser-api.js';
import { writeToClipboard } from '../lib/clipboard.js';
import { initPopup } from './popup-view.js';

initPopup({ document, browserApi: getBrowserApi(), writeClipboard: writeToClipboard });
