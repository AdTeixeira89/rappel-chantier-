import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({ mode }) => ({
  // Mode essai : Firebase est remplacé par un stockage local, pour tester l'app sans projet Firebase.
  resolve: mode === "essai" || mode === "telephone" ? { alias: {
    "firebase/app": fileURLToPath(new URL("./essai/app.js", import.meta.url)),
    "firebase/functions": fileURLToPath(new URL("./essai/app.js", import.meta.url)),
    "firebase/auth": fileURLToPath(new URL("./essai/auth.js", import.meta.url)),
    "firebase/firestore": fileURLToPath(new URL("./essai/firestore.js", import.meta.url)),
  } } : {},
  base: mode === "essai" || mode === "telephone" ? "./" : "/",
  build: { target: "es2020", chunkSizeWarningLimit: 900 },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: ["icone.svg", "icone-180.png"],
      manifest: {
        name: "Rappel Chantier",
        short_name: "Rappel Chantier",
        description: "Clients à rappeler, tournée du jour et bon d’intervention signé, pour l’artisan d’entretien récurrent.",
        lang: "fr",
        start_url: "./#aujourdhui",
        scope: "./",
        id: "rappel-chantier",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f6f8f7",
        theme_color: "#d94e14",
        icons: [
          { src: "icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "icone-512.png", sizes: "512x512", type: "image/png" },
          { src: "icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // L'application entière est mise en cache : elle s'ouvre sans réseau.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: mode === "telephone" ? "index.html" : "/index.html",
        navigateFallbackDenylist: [/^\/r\//, /^\/__/],
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, handler: "CacheFirst", options: { cacheName: "polices", expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } } },
        ],
      },
    }),
  ],
  test: { environment: "node" },
}));
