import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      // "prompt": a new version waits until the user taps Reload (UpdateBanner.vue).
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Overloader",
        short_name: "Overloader",
        description: "Log your lifts and watch progressive overload add up.",
        theme_color: "#14161a",
        background_color: "#14161a",
        id: "/",
        scope: "/",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // The exercise catalog rarely changes, so it can load from cache in a dead-zone gym.
            urlPattern: ({ url }) => url.pathname === "/api/exercises",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "catalog" },
          },
          {
            // Everything else the app reads (recent, an exercise and its history, a day): fresh
            // when there's signal, the last copy when there isn't. Cleared on sign-in/out
            // (session.ts), since responses are per user. Sign-in itself is never cached.
            urlPattern: ({ url, request }) =>
              request.method === "GET" &&
              url.pathname.startsWith("/api/") &&
              !url.pathname.startsWith("/api/auth/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "api",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5180,
    strictPort: true,
    // The API runs on :8000 in dev; proxying keeps it same-origin, so no CORS setup is needed.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  test: { environment: "node" },
});
