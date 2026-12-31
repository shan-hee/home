import { defineConfig } from "vite";
import { resolve } from "path";
import { VitePWA } from "vite-plugin-pwa";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      workbox: {
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/site-config" && !url.search,
            handler: "NetworkFirst",
            options: {
              cacheName: "site-config-v9",
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 1,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/music",
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "music-playlist-v6",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 24 * 60 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/hitokoto" && url.searchParams.get("fresh") !== "1",
            handler: "NetworkFirst",
            options: {
              cacheName: "hitokoto-v2",
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 24 * 60 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/weather",
            handler: "NetworkFirst",
            options: {
              cacheName: "weather-v4",
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 60 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/alerts",
            handler: "NetworkFirst",
            options: {
              cacheName: "weather-alerts-v2",
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 15 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/music/lyric",
            handler: "CacheFirst",
            options: {
              cacheName: "music-lyrics-v1",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname === "/api/wallpaper" && url.searchParams.get("refresh") !== "1",
            handler: "NetworkFirst",
            options: {
              cacheName: "wallpaper-metadata-v2",
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 7 * 24 * 60 * 60,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/api/assets/") && url.searchParams.get("kind") === "site-icon" && url.searchParams.get("download") !== "1",
            handler: "CacheFirst",
            options: {
              cacheName: "site-icon-assets-v1",
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 365 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/api/assets/") && url.searchParams.get("download") !== "1" && url.searchParams.get("kind") !== "site-icon",
            handler: "CacheFirst",
            options: {
              cacheName: "wallpaper-assets-v1",
              expiration: {
                maxEntries: 4,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => ["bing.com", "www.bing.com", "w.wallhaven.cc"].includes(url.hostname),
            handler: "CacheFirst",
            options: {
              cacheName: "remote-wallpaper-images-v1",
              expiration: {
                maxEntries: 6,
                maxAgeSeconds: 7 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/font/") && /\.(?:ttf|woff2?)$/i.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "local-fonts-v1",
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 365 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && /\.(?:png|svg|webp|gif|ico)$/i.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "local-images-v1",
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 30 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      manifest: {
        name: "Home",
        short_name: "Home",
        description: "个人主页",
        lang: "zh-CN",
        display: "standalone",
        start_url: "/",
        theme_color: "#424242",
        background_color: "#424242",
        share_target: {
          action: "/",
          method: "GET",
          params: {
            title: "share_title",
            text: "share_text",
            url: "share_url",
          },
        },
        icons: [
          {
            src: "/images/icon/48.png",
            sizes: "48x48",
            type: "image/png",
          },
          {
            src: "/images/icon/72.png",
            sizes: "72x72",
            type: "image/png",
          },
          {
            src: "/images/icon/96.png",
            sizes: "96x96",
            type: "image/png",
          },
          {
            src: "/images/icon/128.png",
            sizes: "128x128",
            type: "image/png",
          },
          {
            src: "/images/icon/144.png",
            sizes: "144x144",
            type: "image/png",
          },
          {
            src: "/images/icon/192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/images/icon/512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
    }),
  ],
  server: {
    port: 3000,
    open: false,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8788",
        changeOrigin: false,
      },
    },
  },
  resolve: {
    alias: [
      {
        find: "@",
        replacement: resolve(__dirname, "src"),
      },
    ],
  },
  build: {
    chunkSizeWarningLimit: 500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: "vendor-motion",
              test: /[\\/]node_modules[\\/](?:motion|motion-dom|motion-utils|framer-motion)[\\/]/,
              priority: 18,
            },
            {
              name: "vendor-icons",
              test: /[\\/]node_modules[\\/]@iconify[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
});
