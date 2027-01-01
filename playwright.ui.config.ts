import {defineConfig, devices} from '@playwright/test';

const port=Number(process.env.FABRIC_UI_UX_PORT??52992);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local browser preview port');
const origin='http://127.0.0.1:'+port;
export default defineConfig({
 testDir:'./tests/ui',
 testMatch:'**/*.spec.ts',
 fullyParallel:false,
 workers:1,
 timeout:30_000,
 expect:{timeout:8_000},
 outputDir:'./artifacts/ui-ux-pilot/test-results',
 reporter:[['list']],
 use:{
  ...devices['Desktop Chrome'],
  browserName:'chromium',
  channel:'msedge',
  // Specs use the local preview and intercepted fixtures. Block browser background traffic.
  launchOptions:{args:[
   '--disable-background-networking',
   '--disable-quic',
   '--proxy-server=http://127.0.0.1:1',
   '--proxy-bypass-list=127.0.0.1;localhost;[::1]',
  ]},
  baseURL:origin,
  viewport:{width:1440,height:900},
  screenshot:'only-on-failure',
  trace:'retain-on-failure',
 },
 webServer:{
  command:'node scripts/serve-ui-ux-pilot.mjs',
  env:{FABRIC_UI_UX_MODE:'test'},
  url:origin+(process.env.FABRIC_UI_UX_SETTINGS_ONLY==='1'?'/index.html':'/tools/ui-preview/entries/ui-ux-pilot.html'),
  reuseExistingServer:false,
  timeout:120_000,
 },
});
