// 최소 OSC 1.0 인코더 + UDP 송신기 (의존성 없음).
// 우리가 보내는 메시지는 항상 float32 인자만 가지므로 그에 맞춰 단순 구현.

import dgram from "node:dgram";

function oscString(str) {
  const bytes = Buffer.from(str, "ascii");
  const padded = Math.ceil((bytes.length + 1) / 4) * 4; // null 포함 4바이트 정렬
  const buf = Buffer.alloc(padded);
  bytes.copy(buf);
  return buf;
}

// {address, args:[number...]} → OSC 메시지 Buffer (모든 인자 float32)
export function encodeMessage(address, args) {
  const addr = oscString(address);
  const typetag = oscString("," + "f".repeat(args.length));
  const body = Buffer.alloc(args.length * 4);
  for (let i = 0; i < args.length; i++) {
    body.writeFloatBE(args[i], i * 4);
  }
  return Buffer.concat([addr, typetag, body]);
}

export class OscSender {
  constructor({ host = "127.0.0.1", port = 9000 } = {}) {
    this.host = host;
    this.port = port;
    this.socket = dgram.createSocket("udp4");
    this.sent = 0;
  }
  send(address, args) {
    const buf = encodeMessage(address, args);
    this.socket.send(buf, this.port, this.host);
    this.sent++;
  }
  // 메시지 배열을 순차 송신 (개별 메시지)
  sendMany(messages) {
    for (const m of messages) this.send(m.address, m.args);
  }
  close() {
    this.socket.close();
  }
}
