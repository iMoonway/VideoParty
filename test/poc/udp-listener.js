const dgram = require('dgram');

const BROADCAST_PORT = 19876;

const socket = dgram.createSocket('udp4');

socket.on('message', (msg, rinfo) => {
  const data = (() => {
    try { return JSON.parse(msg.toString()); } catch { return null; }
  })();

  if (!data || data.magic !== 'VPARTY01') {
    return;
  }

  const latency = Date.now() - data.ts;
  console.log(`[监听器] 发现 VideoParty 设备:`);
  console.log(`  名称:   ${data.name}`);
  console.log(`  来源:   ${rinfo.address}:${rinfo.port}`);
  console.log(`  地址:   ${(data.addr || []).join(', ')}`);
  console.log(`  端口:   ${data.port}`);
  console.log(`  延迟:   ${latency}ms`);
  console.log(`  时间:   ${new Date().toISOString()}`);
  console.log('---');
});

socket.bind(BROADCAST_PORT, () => {
  console.log(`[监听器] 正在监听 UDP 广播端口 ${BROADCAST_PORT}...`);
  console.log(`[监听器] 等待 VideoParty 设备广播，Ctrl+C 退出\n`);
});

process.on('SIGINT', () => {
  socket.close();
  console.log('\n[监听器] 已停止');
  process.exit(0);
});
