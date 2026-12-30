const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('SakuHarianDesktop', {
  isDesktop: true,
  platform: process.platform,
});
