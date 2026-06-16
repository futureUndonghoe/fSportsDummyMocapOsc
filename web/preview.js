// SSE로 프레임을 받아 5x5 필드에 플레이어와 각 헬멧의 3축 자세를 그린다.
// (칠하기 등 게임 로직은 별도 구현 — 여기선 움직임/각도 확인만)
//
// 각 플레이어에 3축 기즈모(side=X빨강 / up=Y초록 / forward=Z파랑)를 top-down 투영해 그리고,
// HUD에 eulerAngles(3축)와 dir/pitch 수치를 실시간 표시.

import { poseToFields } from "/pose-to-osc.js";

const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const PAD = 30;

let header = null;
let bodyMeta = {};
const rows = {}; // name → HUD DOM

const worldToPx = (x, y, fw, fh) => {
  const sx = (W - 2 * PAD) / fw;
  const sy = (H - 2 * PAD) / fh;
  return [W / 2 + x * sx, H / 2 - y * sy]; // 중심 원점, y 위로 +
};

function setup(h) {
  header = h;
  bodyMeta = {};
  const list = document.getElementById("players");
  list.innerHTML = "";
  for (const b of header.bodies) {
    bodyMeta[b.name] = b;
    const row = document.createElement("div");
    row.style.margin = "6px 0";
    row.innerHTML =
      `<div><span class="sw" style="background:${b.color}"></span><b>${b.name}</b> <span class="dim">(${b.stature}m)</span></div>` +
      `<div class="dim euler" style="padding-left:17px"></div>`;
    list.appendChild(row);
    rows[b.name] = row.querySelector(".euler");
  }
}

function drawGizmo(cx, cy, fields, sizePx) {
  // matrix 행: [side(0..2), up(4..6), forward(8..10)]
  const m = fields.matrix;
  const axes = [
    { v: [m[0], m[1]], c: "#ff5555" }, // side  (X)
    { v: [m[4], m[5]], c: "#55ff55" }, // up    (Y)
    { v: [m[8], m[9]], c: "#5599ff" }, // forward (Z) — eye 방향
  ];
  for (const a of axes) {
    ctx.strokeStyle = a.c;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + a.v[0] * sizePx, cy - a.v[1] * sizePx); // 화면 y 반전
    ctx.stroke();
  }
}

function draw(frame) {
  const [fw, fh] = header.field;
  const pxPerM = (W - 2 * PAD) / fw;

  ctx.clearRect(0, 0, W, H);

  // 필드 테두리 + 1m 격자
  const [x0, y0] = worldToPx(-fw / 2, fh / 2, fw, fh);
  const [x1, y1] = worldToPx(fw / 2, -fh / 2, fw, fh);
  ctx.strokeStyle = "#3a424d";
  ctx.lineWidth = 1;
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.strokeStyle = "#262d36";
  for (let mm = 1; mm < fw; mm++) {
    const [gx] = worldToPx(-fw / 2 + mm, 0, fw, fh);
    ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke();
  }
  for (let mm = 1; mm < fh; mm++) {
    const [, gy] = worldToPx(0, -fh / 2 + mm, fw, fh);
    ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
  }

  for (const [name, p] of Object.entries(frame.poses)) {
    const meta = bodyMeta[name];
    if (!meta) continue;
    const fields = poseToFields(p);
    const [cx, cy] = worldToPx(p.x, p.y, fw, fh);

    drawGizmo(cx, cy, fields, 0.55 * pxPerM);

    const r = 0.14 * pxPerM * (p.z / meta.stature); // 몸통(키 반영)
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#000a";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const [ex, ey, ez] = fields.eulerAngles.map((a) => a.toFixed(1));
    rows[name].textContent =
      `euler ${ex}, ${ey}, ${ez}° | dir ${p.dir.toFixed(1)}° pitch ${p.pitch.toFixed(1)}° z ${p.z.toFixed(2)}m`;
  }
}

async function init() {
  header = await (await fetch("/header")).json();
  setup(header);
  const wanderSec = header.phases.wanderSec;
  const es = new EventSource("/stream");
  es.onmessage = (e) => {
    if (!header) return;
    const frame = JSON.parse(e.data);
    draw(frame);
    document.getElementById("time").textContent = `t = ${frame.t.toFixed(1)}s`;
    document.getElementById("phase").textContent =
      frame.t >= wanderSec ? "▲ 점프 구간" : "● 자유 이동";
  };
}
init();
