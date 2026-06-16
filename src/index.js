#!/usr/bin/env node
// OSC Replay CLI
//
//   node src/index.js play                 생성→OSC 송신(루프)
//   node src/index.js play --preview       + 브라우저 프리뷰
//   node src/index.js play --in <file>     녹화 파일 재생
//   node src/index.js export <file>        생성 결과를 JSONL로 저장
//
// 플래그: --host --port --preview-port --seed --fps --no-loop --duration

import { defaultConfig } from "./config.js";
import { generate } from "./generator.js";
import { Player } from "./player.js";
import { OscSender } from "./osc.js";
import { save, load } from "./recorder.js";
import { startPreviewServer } from "./preview-server.js";

function parseArgs(argv) {
  const cmd = argv[2] || "play";
  const positional = [];
  const flags = {};
  for (let i = 3; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) flags[key] = true;
      else { flags[key] = next; i++; }
    } else positional.push(a);
  }
  return { cmd, positional, flags };
}

function buildConfig(flags) {
  const cfg = structuredClone(defaultConfig);
  if (flags.seed) cfg.seed = Number(flags.seed);
  if (flags.fps) cfg.fps = Number(flags.fps);
  if (flags.host) cfg.osc.host = flags.host;
  if (flags.port) cfg.osc.port = Number(flags.port);
  if (flags.duration) {
    // --duration 은 자유구간 길이만 조정(점프 구간은 유지)
    cfg.phases.wanderSec = Number(flags.duration) - cfg.phases.jumpSec;
  }
  return cfg;
}

async function main() {
  const { cmd, positional, flags } = parseArgs(process.argv);
  const cfg = buildConfig(flags);

  if (cmd === "export") {
    const out = positional[0] || "recordings/default.jsonl";
    const rec = generate(cfg);
    await save(rec, out);
    console.log(`✔ 저장: ${out}  (${rec.frames.length} frames, ${rec.header.durationSec}s @ ${rec.header.fps}fps)`);
    return;
  }

  if (cmd === "play") {
    let rec;
    if (flags.in) {
      rec = await load(flags.in);
      console.log(`▶ 재생: ${flags.in}  (${rec.frames.length} frames)`);
    } else {
      rec = generate(cfg);
      console.log(`▶ 생성 재생: seed=${cfg.seed} ${rec.header.durationSec}s @ ${rec.header.fps}fps`);
    }

    const sender = new OscSender({
      host: flags.in ? (flags.host || defaultConfig.osc.host) : cfg.osc.host,
      port: flags.in ? Number(flags.port || defaultConfig.osc.port) : cfg.osc.port,
    });
    console.log(`→ OSC: udp://${sender.host}:${sender.port}  (개별 메시지)`);

    let onFrame;
    if (flags.preview) {
      const { broadcast } = startPreviewServer({
        header: rec.header,
        port: Number(flags["preview-port"] || 8080),
      });
      onFrame = broadcast;
    }

    const loop = !flags["no-loop"];
    const player = new Player(rec, { sender, onFrame, loop });
    player.start();

    let n = 0;
    const statTimer = setInterval(() => {
      n++;
      process.stdout.write(`\r  보낸 메시지 ${sender.sent}개 | t=${(rec.frames[player.index]?.t ?? 0).toFixed(1)}s   `);
    }, 1000);

    process.on("SIGINT", () => {
      clearInterval(statTimer);
      player.stop();
      sender.close();
      console.log("\n중지.");
      process.exit(0);
    });
    return;
  }

  console.log("알 수 없는 명령:", cmd, "\n사용: play | export");
  process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
