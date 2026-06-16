// 하나의 pose {x, y, z, dir(도), pitch(도)} 로부터 11개 OSC 메시지를 계산.
//
// 샘플 데이터로 검증된 convention:
//   direction(도), 0° = +x 축
//   eye2d  = (cos dir, sin dir)                                   ✓ 샘플 일치
//   eye3d  = (cos pitch·cos dir, cos pitch·sin dir, sin pitch)    ✓ 샘플 일치
//   location3d = (x, y, z),  audioLocation2d = (y, -x)            ✓ 샘플 일치
//   matrix : 행 = [side, up, forward], forward(3번째 행) = eye3d  ✓ 샘플 일치
//            (4x4 row-major, 회전만, 평행이동 0)
//   orientation : 위 회전행렬에서 뽑은 쿼터니언 (x,y,z,w)
//   eulerAngles : 회전행렬에서 추출 (ZYX), 실측 리그의 오프셋과는
//                 다를 수 있음 — 필요하면 convention 맞춰줄 것.

import { RAD, DEG } from "./math.js";

const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// 회전행렬(행 = side,up,forward)에서 쿼터니언 (x,y,z,w)
function matrixToQuat(s, u, f) {
  // 행렬 R (행 벡터). 표준 trace 방식.
  const m00 = s[0], m01 = s[1], m02 = s[2];
  const m10 = u[0], m11 = u[1], m12 = u[2];
  const m20 = f[0], m21 = f[1], m22 = f[2];
  const tr = m00 + m11 + m22;
  let x, y, z, w;
  if (tr > 0) {
    const S = Math.sqrt(tr + 1.0) * 2;
    w = 0.25 * S;
    x = (m21 - m12) / S;
    y = (m02 - m20) / S;
    z = (m10 - m01) / S;
  } else if (m00 > m11 && m00 > m22) {
    const S = Math.sqrt(1.0 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / S;
    x = 0.25 * S;
    y = (m01 + m10) / S;
    z = (m02 + m20) / S;
  } else if (m11 > m22) {
    const S = Math.sqrt(1.0 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / S;
    x = (m01 + m10) / S;
    y = 0.25 * S;
    z = (m12 + m21) / S;
  } else {
    const S = Math.sqrt(1.0 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / S;
    x = (m02 + m20) / S;
    y = (m12 + m21) / S;
    z = 0.25 * S;
  }
  return [x, y, z, w];
}

// 회전행렬 → euler (ZYX, 도)
function matrixToEulerZYX(s, u, f) {
  const m00 = s[0], m10 = u[0], m20 = f[0];
  const m21 = f[1], m22 = f[2];
  const sy = Math.hypot(m00, m10);
  let rx, ry, rz;
  if (sy > 1e-6) {
    rx = Math.atan2(m21, m22);
    ry = Math.atan2(-m20, sy);
    rz = Math.atan2(m10, m00);
  } else {
    rx = Math.atan2(-f[1], u[1]);
    ry = Math.atan2(-m20, sy);
    rz = 0;
  }
  return [rx * DEG, ry * DEG, rz * DEG];
}

// pose → { [subAddress]: number[] }
export function poseToFields(pose) {
  const { x, y, z, dir, pitch } = pose;
  const d = dir * RAD;
  const p = pitch * RAD;
  const cd = Math.cos(d), sd = Math.sin(d);
  const cp = Math.cos(p), sp = Math.sin(p);

  const eye2d = [cd, sd];
  const forward = [cp * cd, cp * sd, sp]; // = eye3d

  // matrix 기저: side = up_world × forward, up = forward × side
  const WORLD_UP = [0, 0, 1];
  const side = norm3(cross(WORLD_UP, forward));
  const up = norm3(cross(forward, side));

  const quat = matrixToQuat(side, up, forward);
  const euler = matrixToEulerZYX(side, up, forward);

  // 4x4 row-major, 회전(행=side,up,forward) + 평행이동 0
  const matrix = [
    side[0], side[1], side[2], 0,
    up[0], up[1], up[2], 0,
    forward[0], forward[1], forward[2], 0,
    0, 0, 0, 1,
  ];

  return {
    location2d: [x, y],
    audioLocation2d: [y, -x],
    location3d: [x, y, z],
    height: [z],
    orientation: quat,
    direction: [dir],
    eye2d,
    eye3d: forward,
    pitch: [pitch],
    eulerAngles: euler,
    matrix,
  };
}

// 송신 순서(샘플 순서와 동일)
export const FIELD_ORDER = [
  "location2d",
  "audioLocation2d",
  "location3d",
  "height",
  "orientation",
  "direction",
  "eye2d",
  "eye3d",
  "pitch",
  "eulerAngles",
  "matrix",
];

// pose → OSC 메시지 배열 [{address, args:[float...]}]
export function poseToMessages(rigidbodyName, pose) {
  const fields = poseToFields(pose);
  return FIELD_ORDER.map((sub) => ({
    address: `/rigidbody/${rigidbodyName}/${sub}`,
    args: fields[sub],
  }));
}
