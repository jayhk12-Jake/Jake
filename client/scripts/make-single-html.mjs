// 미리보기(dist-snapshot)를 "파일 하나짜리" HTML로 묶습니다.
// 화면 코드(JS·CSS)와 데이터(snapshot.json)를 모두 index.html 안에 넣어서,
// 인터넷 서버 없이 파일을 더블클릭하기만 하면 브라우저에서 열립니다.
//   먼저: npm run build:snapshot (서버가 켜져 있어야 함)
//   그다음: npm run build:html  → client/dist-snapshot/stock-dashboard.html
import { readFile, writeFile } from "node:fs/promises";

const DIR = new URL("../dist-snapshot/", import.meta.url);
let html = await readFile(new URL("index.html", DIR), "utf8");
const snapshot = await readFile(new URL("snapshot.json", DIR), "utf8");

// </script> 같은 문자열이 데이터 안에 있어도 HTML이 깨지지 않도록 '<'를 이스케이프합니다.
const safe = (text) => text.replace(/</g, "\\u003c");

// CSS 파일을 <style>로 바꿔 넣기
for (const m of [...html.matchAll(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g)]) {
  const css = await readFile(new URL(m[1], DIR), "utf8");
  html = html.replace(m[0], () => `<style>\n${css}\n</style>`);
}

// JS 파일을 인라인 <script type="module">로 바꿔 넣기 (데이터를 먼저 넣습니다)
const scripts = [...html.matchAll(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/g)];
if (scripts.length !== 1) throw new Error(`JS 파일이 1개여야 합니다 (현재 ${scripts.length}개)`);
const js = await readFile(new URL(scripts[0][1], DIR), "utf8");
html = html.replace(scripts[0][0], () => "");
html = html.replace(
  "</body>",
  () =>
    `<script>window.__SNAPSHOT__ = ${safe(snapshot)};</script>\n` +
    `<script type="module">\n${js.replace(/<\/script/gi, "<\\/script")}\n</script>\n</body>`
);

// 다른 파일을 참조하는 링크(아이콘 등)는 단일 파일에서 열리지 않으므로 제거합니다.
html = html.replace(/<link[^>]*href="\.\/[^"]*"[^>]*>\n?/g, "");

const out = new URL("stock-dashboard.html", DIR);
await writeFile(out, html);
console.log(`단일 HTML 완성: client/dist-snapshot/stock-dashboard.html (${(html.length / 1024).toFixed(0)} KB)`);
