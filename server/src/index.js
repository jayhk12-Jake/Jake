import "dotenv/config";
import express from "express";
import cors from "cors";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import liquidityRoutes from "./routes/liquidity.js";
import m2Routes from "./routes/m2.js";
import dxyRoutes from "./routes/dxy.js";
import stocksRoutes from "./routes/stocks.js";
import watchlistRoutes from "./routes/watchlist.js";
import macroRoutes from "./routes/macro.js";
import statusRoutes from "./routes/status.js";
import volatilityRoutes from "./routes/volatility.js";
import commentaryRoutes from "./routes/commentary.js";
import newsRoutes from "./routes/news.js";
import applyhomeRoutes from "./routes/applyhome.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    fredConfigured: Boolean(process.env.FRED_API_KEY),
    secConfigured: Boolean(process.env.SEC_USER_AGENT),
  });
});

app.use("/api", liquidityRoutes);
app.use("/api", m2Routes);
app.use("/api", dxyRoutes);
app.use("/api", stocksRoutes);
app.use("/api", watchlistRoutes);
app.use("/api", macroRoutes);
app.use("/api", statusRoutes);
app.use("/api", volatilityRoutes);
app.use("/api", commentaryRoutes);
app.use("/api", newsRoutes);
app.use("/api", applyhomeRoutes);

// 내 돈 관리 대시보드(money/): http://localhost:4000/money/ — 입력한 금액은 서버로 보내지 않습니다.
app.use("/money", express.static(fileURLToPath(new URL("../../money/", import.meta.url))));

// 화면(client)을 빌드해 두었으면(cd client && npm run build) 서버가 화면도 함께 보여줍니다.
// → 주소 하나(http://localhost:4000)로 대시보드를 열 수 있습니다.
const CLIENT_DIST = fileURLToPath(new URL("../../client/dist/", import.meta.url));
if (existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "internal_error" });
});

app.listen(PORT, () => {
  console.log(`투자 대시보드 서버 실행 중: http://localhost:${PORT}`);
  console.log(`내 돈 관리 대시보드: http://localhost:${PORT}/money/`);
  if (existsSync(CLIENT_DIST)) console.log(`브라우저에서 http://localhost:${PORT} 을 여세요.`);
  else console.log("화면을 함께 보려면 client 폴더에서 npm run build 를 먼저 실행하세요.");
});
