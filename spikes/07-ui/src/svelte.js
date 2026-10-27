import { mount, flushSync } from 'svelte';
import App from './App.svelte';
import { report } from './common.js';
const t0 = performance.now(); flushSync(() => mount(App, { target: document.getElementById('app') })); report('svelte', t0);
