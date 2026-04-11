const dgram = require('dgram');
const os = require('os');

const BROADCAST_PORT = 19876;
const BROADCAST_INTERVAL = 2000;
const MAGIC_PREFIX = 'VPARTY01';

function getLocalAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

function buildMessage(meta = {}) {
  const payload = JSON.stringify({
    magic: MAGIC_PREFIX,
    ts: Date.now(),
    addr: getLocalAddresses(),
    name: meta.name || os.hostname(),
    port: meta.port || 0
  });
  return Buffer.from(payload);
}

function parseMessage(buf) {
  try {
    const data = JSON.parse(buf.toString());
    if (data.magic !== MAGIC_PREFIX) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

const socket = dgram.createSocket('udp4');
const meta = {
  name: process.argv[2] || os.hostname(),
  port: parseInt(process.argv[3], 10) || 0
};

socket.bind(() => {
  socket.setBroadcast(true);
  console.log(`[广播器] 已启动 - 主机: ${meta.name}`);
  console.log(`[广播器] 本地 IP: ${getLocalAddresses().join(', ')}`);
  console.log(`[广播器] 广播端口: ${BROADCAST_PORT}`);
  console.log(`[广播器] 附加端口: ${meta.port}`);
  console.log(`[广播器] 每 ${BROADCAST_INTERVAL}ms 广播一次，Ctrl+C 退出\n`);

  const interval = setInterval(() => {
    const msg = buildMessage(meta);
    socket.send(msg, 0, msg.length, BROADCAST_PORT, '255.255.255.255', (err) => {
      if (err) {
        console.error(`[广播器] 发送失败: ${err.message}`);
      } else {
        console.log(`[广播器] 已广播 @ ${new Date().toISOString()}`);
      }
    });
  }, BROADCAST_INTERVAL);

  process.on('SIGINT', () => {
    clearInterval(interval);
    socket.close();
    console.log('\n[广播器] 已停止');
    process.exit(0);
  });
});
