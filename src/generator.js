// 절차적으로 4명의 헬멧 궤적을 생성 → recording {header, frames[]}.
// 결정적(seed 고정): 같은 config면 항상 같은 리플레이.
//
// 이동: Reynolds wander + 경계 회피 + 분리(boid) 를 속도/가속으로 적분.
// 높이: 자유구간엔 stature - crouch, 마지막 구간엔 반복 점프.

import {
  v2, add, sub, scale, norm, limit, len, heading,
  DEG, RAD, clamp, mulberry32, makeNoise1D,
} from "./math.js";

export function generate(config) {
  const { fps, field, margin, phases, bodies, motion, crouch, jump, pitch } = config;
  const dt = 1 / fps;
  const totalSec = phases.wanderSec + phases.jumpSec;
  const frameCount = Math.round(totalSec * fps);
  const halfW = field.width / 2;
  const halfH = field.height / 2;

  const rand = mulberry32(config.seed);

  // 플레이어별 상태 + 개인 노이즈 발생기
  const state = bodies.map((b, i) => {
    // 4분면에 흩어 시작
    const sx = i % 2 === 0 ? -1 : 1;
    const sy = i < 2 ? -1 : 1;
    const pos = v2(
      sx * (halfW * 0.5 + (rand() - 0.5) * 0.6),
      sy * (halfH * 0.5 + (rand() - 0.5) * 0.6)
    );
    const a0 = rand() * Math.PI * 2;
    return {
      ...b,
      pos,
      vel: scale(v2(Math.cos(a0), Math.sin(a0)), motion.maxSpeed * 0.5),
      wanderTheta: rand() * Math.PI * 2,
      nWander: makeNoise1D((config.seed ^ (i * 0x1111)) >>> 0),
      nCrouch: makeNoise1D((config.seed ^ (i * 0x2222)) >>> 0),
      nPitch: makeNoise1D((config.seed ^ (i * 0x3333)) >>> 0),
      jumpPhase: rand(), // 점프 위상 개인차
    };
  });

  const frames = [];

  for (let f = 0; f < frameCount; f++) {
    const t = f * dt;
    const inJump = t >= phases.wanderSec;

    // --- 1) crouch / 점프로 height & 속도계수 먼저 결정 ---
    const dynamics = state.map((s) => {
      let z, speedFactor, look;
      if (!inJump) {
        const c = s.nCrouch(t * crouch.freq); // 0..1
        const depth = c * crouch.maxDepth;
        z = s.stature - depth;
        speedFactor = 1 - (1 - crouch.speedFactor) * c;
        look = pitch.base + (pitch.crouchLook - pitch.base) * c;
      } else {
        // 반복 점프: 0..1 위상의 포물선 bounce
        const ph = ((t - phases.wanderSec) / jump.period + s.jumpPhase) % 1;
        const bounce = 4 * ph * (1 - ph); // 0→1→0 포물선
        z = s.stature + bounce * jump.height;
        speedFactor = jump.keepMoving;
        look = pitch.base + (pitch.jumpLook - pitch.base) * bounce;
      }
      look += (s.nPitch(t * 0.6) - 0.5) * 2 * pitch.noise;
      return { z, speedFactor, look };
    });

    // --- 2) 조향력 계산 → 속도/위치 적분 ---
    for (let i = 0; i < state.length; i++) {
      const s = state[i];
      const dyn = dynamics[i];

      // wander (Reynolds): 진행방향 앞 원 위의 한 점을 목표로
      s.wanderTheta += (s.nWander(t * motion.wanderFreq) - 0.5) * 2 * motion.wanderChange * dt * fps * dt;
      const dirVec = len(s.vel) > 1e-4 ? norm(s.vel) : v2(Math.cos(s.wanderTheta), Math.sin(s.wanderTheta));
      const circle = scale(dirVec, motion.wanderDistance);
      const offset = scale(v2(Math.cos(s.wanderTheta), Math.sin(s.wanderTheta)), motion.wanderRadius);
      let force = norm(add(circle, offset));

      // 경계 회피: 벽 margin 안으로 들어오면 안쪽으로 미는 힘
      const bx =
        s.pos[0] > halfW - margin ? -(s.pos[0] - (halfW - margin)) / margin :
        s.pos[0] < -halfW + margin ? (-halfW + margin - s.pos[0]) / margin : 0;
      const by =
        s.pos[1] > halfH - margin ? -(s.pos[1] - (halfH - margin)) / margin :
        s.pos[1] < -halfH + margin ? (-halfH + margin - s.pos[1]) / margin : 0;
      force = add(force, scale(v2(bx, by), motion.boundaryWeight));

      // 분리: 다른 플레이어가 가까우면 멀어지는 힘 (겹침 방지)
      let sep = v2(0, 0);
      for (let j = 0; j < state.length; j++) {
        if (j === i) continue;
        const d = sub(s.pos, state[j].pos);
        const dist = len(d);
        if (dist > 1e-4 && dist < motion.separation.radius) {
          sep = add(sep, scale(norm(d), (motion.separation.radius - dist) / motion.separation.radius));
        }
      }
      force = add(force, scale(sep, motion.separation.weight));

      // 적분
      const acc = limit(force, motion.maxForce);
      let vel = add(s.vel, scale(acc, dt));
      vel = limit(vel, motion.maxSpeed * dyn.speedFactor);
      s.vel = vel;
      s.pos = add(s.pos, scale(vel, dt));
      // 안전 클램프 (벽 밖으로 못 나가게)
      s.pos[0] = clamp(s.pos[0], -halfW, halfW);
      s.pos[1] = clamp(s.pos[1], -halfH, halfH);
    }

    // --- 3) 프레임 기록 ---
    const poses = {};
    for (let i = 0; i < state.length; i++) {
      const s = state[i];
      const dyn = dynamics[i];
      const dir = (heading(s.vel) * DEG + 360) % 360;
      poses[s.name] = {
        x: round(s.pos[0]),
        y: round(s.pos[1]),
        z: round(dyn.z),
        dir: round(dir),
        pitch: round(dyn.look),
      };
    }
    frames.push({ type: "frame", t: round(t), poses });
  }

  return {
    header: {
      type: "header",
      version: 1,
      fps,
      durationSec: totalSec,
      frameCount,
      units: "m",
      field: [field.width, field.height],
      origin: "center",
      phases,
      bodies: bodies.map((b) => ({ name: b.name, stature: b.stature, color: b.color })),
      seed: config.seed,
    },
    frames,
  };
}

const round = (v) => Math.round(v * 1e5) / 1e5;
