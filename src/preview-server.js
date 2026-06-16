// 브라우저 프리뷰용 초경량 HTTP + SSE 서버 (의존성 없음).
// GET /            → web/index.html
// GET /header      → recording 헤더(JSON)
// GET /stream      → text/event-stream, 매 프레임 poses 전송

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "../web");

export function startPreviewServer({ header, port = 8080 } = {}) {
  const clients = new Set();

  const server = http.createServer((req, res) => {
    if (req.url === "/" || req.url === "/index.html") {
      sendFile(res, path.join(WEB_DIR, "index.html"), "text/html");
    } else if (req.url === "/preview.js") {
      sendFile(res, path.join(WEB_DIR, "preview.js"), "text/javascript");
    } else if (req.url === "/pose-to-osc.js") {
      sendFile(res, path.join(__dirname, "pose-to-osc.js"), "text/javascript");
    } else if (req.url === "/math.js") {
      sendFile(res, path.join(__dirname, "math.js"), "text/javascript");
    } else if (req.url === "/header") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(header));
    } else if (req.url === "/stream") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write("retry: 1000\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
    } else {
      res.writeHead(404);
      res.end("not found");
    }
  });

  server.listen(port, () => {
    console.log(`▶ 프리뷰: http://localhost:${port}`);
  });

  // 매 프레임 호출 → 모든 SSE 클라이언트로 push
  const broadcast = (frame, index) => {
    if (clients.size === 0) return;
    const data = `data: ${JSON.stringify({ t: frame.t, index, poses: frame.poses })}\n\n`;
    for (const res of clients) res.write(data);
  };

  return { server, broadcast };
}

function sendFile(res, file, type) {
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": type });
    res.end(buf);
  });
}
