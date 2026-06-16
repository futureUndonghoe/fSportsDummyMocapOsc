// 리플레이 기본 설정. CLI 플래그로 일부 덮어쓸 수 있음.

export const defaultConfig = {
  seed: 1234,
  fps: 60,

  // 송신 대상 (Motive→OSC 를 대체)
  osc: { host: "127.0.0.1", port: 9000 },

  // 5x5m, 중심 원점 → x,y ∈ [-2.5, 2.5]
  field: { width: 5, height: 5 },
  margin: 0.45, // 벽에서 이만큼 전에 안쪽으로 선회

  // 구간: 50초 자유 이동 + 10초 점프 (총 60초 루프)
  phases: { wanderSec: 50, jumpSec: 10 },

  // 플레이어 (헬멧). stature = 서 있을 때 키(m)
  bodies: [
    { name: "helmet1", stature: 1.75, color: "#ff4d4d" },
    { name: "helmet2", stature: 1.6, color: "#4d9bff" },
    { name: "helmet3", stature: 1.82, color: "#4dff88" },
    { name: "helmet4", stature: 1.68, color: "#ffd24d" },
  ],

  motion: {
    maxSpeed: 1.25, // m/s
    maxForce: 2.5, // 가속 한계
    wanderRadius: 1.0,
    wanderDistance: 1.2,
    wanderFreq: 0.5, // 노이즈로 wander 각도가 변하는 속도
    wanderChange: 1.6, // 한 스텝당 wander 각도 변화량(rad scale)
    boundaryWeight: 3.0,
    separation: { radius: 0.7, weight: 4.0 }, // 같은 순간 겹침 방지
  },

  crouch: {
    maxDepth: 0.4, // 낮은 자세로 최대 이만큼 height 감소(m)
    freq: 0.35, // crouch 변동 속도
    speedFactor: 0.65, // 깊게 앉을수록 느려짐 (영역 더 칠하기)
  },

  jump: {
    height: 0.55, // 점프 정점에서 stature + 이만큼
    period: 0.7, // 점프 1회 주기(초)
    keepMoving: 0.6, // 점프 구간 이동 속도 비율
  },

  pitch: {
    base: -4, // 평소 약간 아래를 봄 (샘플 ≈ -5°)
    crouchLook: -18, // 앉을수록 더 아래
    jumpLook: 6, // 점프 정점에선 살짝 위
    noise: 3,
  },
};
