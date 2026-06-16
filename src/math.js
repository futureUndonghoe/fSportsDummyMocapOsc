// 작은 벡터/각도/노이즈 유틸 (의존성 없음)

export const TWO_PI = Math.PI * 2;
export const DEG = 180 / Math.PI;
export const RAD = Math.PI / 180;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// --- 2D 벡터 (플레인 배열 [x,y]) ---
export const v2 = (x = 0, y = 0) => [x, y];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const scale = (a, s) => [a[0] * s, a[1] * s];
export const len = (a) => Math.hypot(a[0], a[1]);
export const norm = (a) => {
  const l = len(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l] : [0, 0];
};
export const limit = (a, max) => {
  const l = len(a);
  return l > max ? scale(a, max / l) : a;
};
export const heading = (a) => Math.atan2(a[1], a[0]); // radians

// --- 시드 PRNG (mulberry32) ---
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t |= 0;
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// --- 1D 값 노이즈 (부드러운 보간) ---
// 시드별로 결정적이고 [0,1] 범위의 매끄러운 곡선. wander/crouch 구동에 사용.
export function makeNoise1D(seed) {
  // 정수 격자에 난수값을 캐싱, cubic smoothstep 보간
  const rand = mulberry32(seed);
  const grid = new Map();
  const at = (i) => {
    if (!grid.has(i)) {
      // i를 다시 시드에 섞어 위치 의존 난수 (음수 인덱스 지원)
      const r = mulberry32((seed ^ (i * 0x9e3779b1)) >>> 0);
      grid.set(i, r());
    }
    return grid.get(i);
  };
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f); // smoothstep
    return lerp(at(i), at(i + 1), u);
  };
}
