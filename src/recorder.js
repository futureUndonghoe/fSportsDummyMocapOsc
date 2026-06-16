// recording 객체 ↔ JSONL 파일 (export / import).
// 1줄 = header, 이후 1줄 = frame. 대용량/스트리밍 친화적.

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

export function save(recording, filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const out = fs.createWriteStream(filePath);
  out.write(JSON.stringify(recording.header) + "\n");
  for (const fr of recording.frames) out.write(JSON.stringify(fr) + "\n");
  out.end();
  return new Promise((res) => out.on("finish", res));
}

export async function load(filePath) {
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });
  let header = null;
  const frames = [];
  for await (const line of rl) {
    const s = line.trim();
    if (!s) continue;
    const obj = JSON.parse(s);
    if (obj.type === "header") header = obj;
    else if (obj.type === "frame") frames.push(obj);
  }
  if (!header) throw new Error(`헤더 없음: ${filePath}`);
  return { header, frames };
}
