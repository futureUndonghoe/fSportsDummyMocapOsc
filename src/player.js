// recording을 fps에 맞춰 재생하며 OSC 송신. 끝나면 처음으로 루프.
// onFrame(frame, index) 콜백으로 프리뷰 등에 같은 데이터를 흘려보냄.

import { poseToMessages } from "./pose-to-osc.js";

export class Player {
  constructor(recording, { sender, onFrame, loop = true } = {}) {
    this.recording = recording;
    this.sender = sender;
    this.onFrame = onFrame;
    this.loop = loop;
    this.fps = recording.header.fps;
    this.frames = recording.frames;
    this.index = 0;
    this.running = false;
    this._timer = null;
    this._startAt = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._startAt = performance.now();
    this._frame0 = this.index;
    this._tick();
  }

  stop() {
    this.running = false;
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
  }

  _emit(frame, index) {
    if (this.sender) {
      for (const [name, pose] of Object.entries(frame.poses)) {
        this.sender.sendMany(poseToMessages(name, pose));
      }
    }
    if (this.onFrame) this.onFrame(frame, index);
  }

  _tick() {
    if (!this.running) return;
    const frame = this.frames[this.index];
    this._emit(frame, this.index);

    let next = this.index + 1;
    if (next >= this.frames.length) {
      if (!this.loop) {
        this.running = false;
        return;
      }
      next = 0;
      this._startAt = performance.now();
      this._frame0 = 0;
    }
    this.index = next;

    // 드리프트 보정: 시작점 기준 목표 시각으로 스케줄
    const elapsedFrames = this.index - this._frame0;
    const targetMs = this._startAt + (elapsedFrames * 1000) / this.fps;
    const delay = Math.max(0, targetMs - performance.now());
    this._timer = setTimeout(() => this._tick(), delay);
  }
}
