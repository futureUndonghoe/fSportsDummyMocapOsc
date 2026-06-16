# OSC Replay — 미래운동회 땅따먹기

Motive/NatNet 형태의 OSC 메시지를 **절차적으로 생성**해, 4명의 플레이어(헬멧)가
5×5m 경기장을 실제로 돌아다니는 것처럼 보이는 OSC 스트림을 송신한다.
의존성 없음 (Node 18+, `dgram`으로 OSC 직접 인코딩, 프리뷰는 `http`+SSE).

## 빠른 시작

```bash
node src/index.js play                 # 생성→OSC 송신 (127.0.0.1:9000, 60fps, 60초 루프)
node src/index.js play --preview       # + 브라우저 프리뷰 (http://localhost:8080)
node src/index.js export out.jsonl     # 생성 결과를 파일로 저장
node src/index.js play --in out.jsonl  # 저장된 녹화 재생
```

플래그: `--host --port --preview-port --seed --fps --duration --no-loop`

## 동작

- 구간: **50초 자유 이동 + 10초 점프** = 60초 루프 (`config.js` `phases`)
- 이동: Reynolds wander + 경계 회피 + 플레이어 분리(같은 순간 겹침 방지)
- 높이: 플레이어별 키(stature)가 다름. 자유구간엔 낮은 자세(crouch)로 내려가고,
  마지막 구간엔 반복 점프(`config.js` `jump`)
- 결정적: `seed`가 같으면 항상 같은 리플레이

## OSC 출력

한 프레임 = `helmet1~4` × 11개 서브주소 = **44개 개별 메시지**.
모든 인자는 float32. 11개 필드는 하나의 pose `{x, y, z, dir, pitch}`에서 계산.

```
/rigidbody/<name>/location2d        x y
/rigidbody/<name>/audioLocation2d   y -x
/rigidbody/<name>/location3d        x y z
/rigidbody/<name>/height            z
/rigidbody/<name>/orientation       qx qy qz qw
/rigidbody/<name>/direction         deg (0°=+x)
/rigidbody/<name>/eye2d             cos dir, sin dir
/rigidbody/<name>/eye3d             forward (pitch 반영)
/rigidbody/<name>/pitch             deg
/rigidbody/<name>/eulerAngles       rx ry rz (도, ZYX)
/rigidbody/<name>/matrix            4x4 row-major (행=side,up,forward)
```

좌표계: 미터, 5×5m **중심 원점** → x,y ∈ [-2.5, 2.5].
`location2d/3d`, `height`, `direction`, `eye2d/eye3d`, `audioLocation2d`, `matrix`는
실측 샘플 convention과 일치하도록 검증됨. `orientation`/`eulerAngles`는 그
회전행렬에서 일관되게 유도 — 실측 리그의 euler 오프셋과는 다를 수 있음(필요시 맞춤).

## 녹화 포맷 (export/import)

JSONL: 1줄 header + 프레임당 1줄.

```jsonc
{"type":"header","fps":60,"durationSec":60,"units":"m","field":[5,5],"origin":"center", ...}
{"type":"frame","t":0.0,"poses":{"helmet1":{"x":-0.98,"y":-1.38,"z":1.72,"dir":325.3,"pitch":-7.6}, ...}}
```

> 추후: 실제 들어오는 OSC를 받아 같은 포맷으로 녹화하는 모듈을 추가하면
> 동일한 재생 경로로 재사용 가능.

## 파일 구조

```
src/
  config.js         설정 (필드/구간/플레이어/모션/점프)
  math.js           벡터·시드 노이즈 유틸
  generator.js      절차적 궤적 생성 → recording
  pose-to-osc.js    pose → 11개 OSC 필드 (검증된 수식)
  osc.js            OSC 인코딩 + UDP 송신
  recorder.js       JSONL export/import
  player.js         프레임 재생 루프 (송신 + 프리뷰 콜백)
  preview-server.js http + SSE 프리뷰 서버
  index.js          CLI
web/                브라우저 프리뷰 (필드 + 3축 자세 표시)
```
