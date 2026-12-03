import { getBrowserApi } from '../lib/browser-api.js';
import { initOptions } from './options-view.js';

initOptions({ document, browserApi: getBrowserApi() });
