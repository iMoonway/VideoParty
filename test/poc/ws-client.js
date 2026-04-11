const net = require('net');

const SERVER_HOST = process.argv[2] || '127.0.0.1';
const SERVER_PORT = parseInt(process.argv[3], 10) || 9876;
const PING_INTERVAL = 1000;
const CLIENT_NAME = process.argv[4] || 'Client-A';

function handshake(key) {
  const crypto = require('crypto');
  const lines = [
    'GET / HTTP/1.1',
    'Host: ' + SERVER_HOST + ':' + SERVER_PORT,
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Key: ' + key,
    'Sec-WebSocket-Version: 13',
    '', ''
  ];
  return lines.join('\r\n');
}

function encodeFrame(data) {
  const payload = typeof data === 'string' ? Buffer.from(data) : data;
  const mask = Buffer.from([0x12, 0x34, 0x56, 0x78]);
  let header;

  if (payload.length < 126) {
    header = Buffer.alloc(6);
    header[0] = 0x81;
    header[1] = 0x80 | payload.length;
    mask.copy(header, 2);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(8);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
    mask.copy(header, 4);
  } else {
    header = Buffer.alloc(14);
    header[0] = 0x81;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
    mask.copy(header, 10);
  }

  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) {
    masked[i] = payload[i] ^ mask[i % 4];
  }

  return Buffer.concat([header, masked]);
}

function decodeFrame(buf) {
  if (buf.length < 2) return null;

  const opcode = buf[0] & 0x0f;
  let payloadLen = buf[1] & 0x7f;
  let payloadStart = 2;

  if (payloadLen === 126) {
    payloadLen = buf.readUInt16BE(2);
    payloadStart = 4;
  } else if (payloadLen === 127) {
    payloadLen = Number(buf.readBigUInt64BE(2));
    payloadStart = 10;
  }

  if (buf.length < payloadStart + payloadLen) return null;

  const payload = buf.slice(payloadStart, payloadStart + payloadLen);
  return { opcode, payload, totalLen: payloadStart + payloadLen };
}

const crypto = require('crypto');
const wsKey = crypto.randomBytes(16).toString('base64');

const socket = net.createConnection({ host: SERVER_HOST, port: SERVER_PORT }, () => {
  socket.write(handshake(wsKey));
  console.log(`[客户端] ${CLIENT_NAME} 已连接到 ${SERVER_HOST}:${SERVER_PORT}`);
});

let handshakeDone = false;
let buffer = Buffer.alloc(0);
let latencies = [];

socket.on('data', (data) => {
  buffer = Buffer.concat([buffer, data]);

  if (!handshakeDone) {
    const headerEnd = buffer.indexOf('\r\n\r\n');
    if (headerEnd === -1) return;

    buffer = buffer.slice(headerEnd + 4);
    handshakeDone = true;

    console.log(`[客户端] WebSocket 握手完成，开始延迟测试\n`);

    const interval = setInterval(() => {
      const ping = JSON.stringify({ type: 'ping', ts: Date.now(), name: CLIENT_NAME });
      socket.write(encodeFrame(ping));
    }, PING_INTERVAL);

    process.on('SIGINT', () => {
      clearInterval(interval);
      printStats();
      socket.write(encodeFrame(Buffer.from([0x88, 0x00])));
      socket.end();
      console.log('\n[客户端] 已断开');
      process.exit(0);
    });
  }

  while (buffer.length > 0) {
    const frame = decodeFrame(buffer);
    if (!frame) break;
    buffer = buffer.slice(frame.totalLen);

    if (frame.opcode === 0x8) {
      console.log('[客户端] 服务端关闭连接');
      process.exit(0);
    }

    try {
      const msg = JSON.parse(frame.payload.toString());
      if (msg.type === 'pong') {
        const now = Date.now();
        const latency = now - msg.ts;
        latencies.push(latency);
        console.log(`[客户端] ping → pong | 发送: ${msg.ts} | 服务器: ${msg.serverTs} | 接收: ${now} | 延迟: ${latency}ms`);
      } else {
        console.log(`[客户端] 收到广播: ${frame.payload.toString()}`);
      }
    } catch {}
  }
});

socket.on('error', (err) => {
  console.error(`[客户端] 连接错误: ${err.message}`);
  process.exit(1);
});

socket.on('close', () => {
  if (handshakeDone) {
    printStats();
  }
});

function printStats() {
  if (latencies.length === 0) {
    console.log('\n[统计] 无延迟数据');
    return;
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  const avg = latencies.reduce((s, v) => s + v, 0) / latencies.length;
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const p99 = sorted[Math.floor(sorted.length * 0.99)];

  console.log('\n========== 延迟统计 ==========');
  console.log(`  样本数:  ${latencies.length}`);
  console.log(`  最小值:  ${min}ms`);
  console.log(`  最大值:  ${max}ms`);
  console.log(`  平均值:  ${avg.toFixed(1)}ms`);
  console.log(`  P50:     ${p50}ms`);
  console.log(`  P95:     ${p95}ms`);
  console.log(`  P99:     ${p99}ms`);
  console.log('================================');
}
