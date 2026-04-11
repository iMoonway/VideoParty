const http = require('http');

const WS_PORT = parseInt(process.argv[2], 10) || 9876;

function handshake(socket, key) {
  const crypto = require('crypto');
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-5AB5A3E86FAA')
    .digest('base64');

  const response = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '', ''
  ].join('\r\n');

  socket.write(response);
}

function decodeFrame(buf) {
  if (buf.length < 2) return null;

  const opcode = buf[0] & 0x0f;
  let payloadLen = buf[1] & 0x7f;
  let maskStart = 2;

  if (payloadLen === 126) {
    payloadLen = buf.readUInt16BE(2);
    maskStart = 4;
  } else if (payloadLen === 127) {
    payloadLen = Number(buf.readBigUInt64BE(2));
    maskStart = 10;
  }

  if (buf.length < maskStart + 4 + payloadLen) return null;

  const mask = buf.slice(maskStart, maskStart + 4);
  const payloadStart = maskStart + 4;
  const payload = Buffer.alloc(payloadLen);

  for (let i = 0; i < payloadLen; i++) {
    payload[i] = buf[payloadStart + i] ^ mask[i % 4];
  }

  return { opcode, payload, totalLen: payloadStart + payloadLen };
}

function encodeFrame(data) {
  const payload = typeof data === 'string' ? Buffer.from(data) : data;
  const maskBit = 0;
  let header;

  if (payload.length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = maskBit | payload.length;
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = maskBit | 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = maskBit | 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }

  return Buffer.concat([header, payload]);
}

const clients = new Map();
let clientIdCounter = 0;

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end('VideoParty Sync Server');
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  handshake(socket, key);

  const clientId = ++clientIdCounter;
  clients.set(clientId, { socket, buffer: Buffer.alloc(0) });

  console.log(`[服务器] 客户端 #${clientId} 已连接 (${clients.size} 在线)`);

  const broadcast = (sender, msg) => {
    const frame = encodeFrame(msg);
    for (const [id, client] of clients) {
      if (id !== sender) {
        try {
          client.socket.write(frame);
        } catch {}
      }
    }
  };

  socket.on('data', (data) => {
    const client = clients.get(clientId);
    if (!client) return;

    client.buffer = Buffer.concat([client.buffer, data]);

    while (client.buffer.length > 0) {
      const frame = decodeFrame(client.buffer);
      if (!frame) break;

      client.buffer = client.buffer.slice(frame.totalLen);

      if (frame.opcode === 0x8) {
        console.log(`[服务器] 客户端 #${clientId} 断开`);
        clients.delete(clientId);
        return;
      }

      const text = frame.payload.toString();
      console.log(`[服务器] 收到 #${clientId}: ${text}`);

      try {
        const msg = JSON.parse(text);
        if (msg.type === 'ping') {
          const pong = JSON.stringify({ type: 'pong', ts: msg.ts, serverTs: Date.now() });
          socket.write(encodeFrame(pong));
        } else {
          broadcast(clientId, text);
        }
      } catch {}
    }
  });

  socket.on('close', () => {
    clients.delete(clientId);
    console.log(`[服务器] 客户端 #${clientId} 连接关闭 (${clients.size} 在线)`);
  });

  socket.on('error', (err) => {
    console.error(`[服务器] 客户端 #${clientId} 错误: ${err.message}`);
    clients.delete(clientId);
  });
});

server.listen(WS_PORT, '0.0.0.0', () => {
  console.log(`[服务器] WebSocket 同步服务已启动`);
  console.log(`[服务器] 监听端口: ${WS_PORT}`);
  console.log(`[服务器] 等待客户端连接，Ctrl+C 退出\n`);
});

process.on('SIGINT', () => {
  console.log('\n[服务器] 正在关闭...');
  for (const [, client] of clients) {
    try { client.socket.destroy(); } catch {}
  }
  server.close();
  console.log('[服务器] 已停止');
  process.exit(0);
});
