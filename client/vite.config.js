import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// VITE_SNAPSHOT=1 이면 서버 없이 열리는 미리보기 페이지로 빌드합니다(npm run build:snapshot).
// 미리보기는 어느 주소 아래에서든 열리도록 상대 경로(./)를 쓰고, 앱 설치(PWA) 기능은 뺍니다.
const snapshot = process.env.VITE_SNAPSHOT === "1";

export default defineConfig({
  base: snapshot ? "./" : "/",
  build: snapshot ? { outDir: "dist-snapshot" } : {},
  plugins: [
    react(),
    !snapshot &&
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["apple-touch-icon.png"],
        manifest: {
          name: "투자 대시보드",
          short_name: "투자 대시보드",
          description: "관심 종목, 경제지표, 거래량 순위, 변동성, 글로벌 유동성 대시보드",
          lang: "ko",
          start_url: "/",
          display: "standalone",
          background_color: "#f9f9f7",
          theme_color: "#2a78d6",
          icons: [
            { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          // API 응답은 실시간성이 중요하므로 네트워크 우선, 오프라인일 때만 캐시 사용
          runtimeCaching: [
            {
              urlPattern: /\/api\/.*/,
              handler: "NetworkFirst",
              options: {
                cacheName: "api-cache",
                networkTimeoutSeconds: 8,
                expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 6 },
              },
            },
          ],
        },
      }),
  ].filter(Boolean),
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
