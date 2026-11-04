// Worker penghentian PWA lama: hapus hanya cache abc-school-*, lepas registrasi, lalu muat ulang klien.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith('abc-school-')).map(key => caches.delete(key)));
  await self.registration.unregister();
  for (const client of await self.clients.matchAll({type: 'window'})) client.navigate(client.url).catch(() => {});
})()));
