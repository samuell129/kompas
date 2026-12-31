// Precache the static export so the app opens offline. Graph/login traffic is cross-origin and
// intentionally has NO runtimeCaching rule, so it always goes straight to the network.
module.exports = {
  globDirectory: 'dist',
  globPatterns: ['**/*.{html,js,css,png,webp,ttf,json}'],
  globIgnores: ['sw.js', 'workbox-*.js'],
  swDest: 'dist/sw.js',
  modifyURLPrefix: { '': '/kompas/' },
  navigateFallback: '/kompas/index.html',
  maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  skipWaiting: true,
  // Its map would publish the folder names of the PC that built it.
  sourcemap: false,
  // Reminders: shows the messages sent to this device.
  importScripts: ['/kompas/push-sw.js'],
};
