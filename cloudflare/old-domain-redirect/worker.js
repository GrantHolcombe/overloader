// Cloudflare Worker "pumpmap-old-domain", custom domain overloader.hiregrant.today
//
// The app's old address, until it's dropped (Grant, 2026-12-02: keep it "for a while"; see the
// board card). Everything gets a permanent redirect to the same path on pumpmap.app, except the
// service worker:
//
// Browsers that used the app at the old address still have its service worker, which serves the
// cached app shell without touching the network, so they never see a redirect for a page. And
// when it checks for an update, a redirected sw.js counts as a failed update and the old one
// keeps running. So /sw.js answers with a worker that replaces it, unregisters itself, clears
// its caches and reloads any open tab, which then hits the redirect.
//
// Entries still waiting in the old address's offline queue (localStorage) can't move across
// origins; they stay on that browser's old origin.
//
// Deploy: Workers & Pages > Create > Hello World, name it pumpmap-old-domain, paste this file,
// Deploy, then Settings > Domains & Routes > Add > Custom domain: overloader.hiregrant.today
// (Cloudflare creates the DNS record and certificate). Remove it by deleting the Worker.

const TARGET = "https://pumpmap.app";

// Replaces the old service worker, then removes itself.
const RETIRE_SW = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    const tabs = await self.clients.matchAll({ type: "window" });
    for (const tab of tabs) tab.navigate(tab.url);
  })());
});
`;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/sw.js") {
      return new Response(RETIRE_SW, {
        headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
      });
    }
    return Response.redirect(`${TARGET}${url.pathname}${url.search}`, 301);
  },
};
