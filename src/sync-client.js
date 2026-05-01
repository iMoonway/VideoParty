const WebSocket = require('ws');
const EventEmitter = require('events');

class SyncClient extends EventEmitter {
  constructor() {
    super();
    this.ws = null;
    this.connected = false;
  }

  connect(host, port, callback) {
    if (this.ws && this.connected) {
      return false;
    }

    const url = `ws://${host}:${port}`;
    this.ws = new WebSocket(url);

    this.ws.on('open', () => {
      this.connected = true;
      if (callback) callback();
    });

    this.ws.on('message', (data) => {
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      if (msg.type === 'pong') {
        const latency = Date.now() - msg.ts;
        this.emit('pong', latency);
        return;
      }

      this.emit('message', msg);
    });

    this.ws.on('close', () => {
      this.connected = false;
      this.emit('disconnected');
    });

    this.ws.on('error', () => {
      this.connected = false;
    });

    return true;
  }

  send(data) {
    if (!this.ws || !this.connected) {
      return false;
    }

    const msg = typeof data === 'string' ? data : JSON.stringify(data);
    this.ws.send(msg);
    return true;
  }

  ping() {
    this.send({ type: 'ping', ts: Date.now() });
  }

  verifyFileHash(fileHash, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      if (!this.ws || !this.connected) {
        reject(new Error('未连接到同步服务端'));
        return;
      }

      if (typeof fileHash !== 'string' || !fileHash) {
        reject(new Error('文件 hash 无效'));
        return;
      }

      const onMessage = (data) => {
        if (!data || data.type !== 'verify-file-hash-result') {
          return;
        }
        cleanup();
        resolve(data);
      };

      const cleanup = () => {
        clearTimeout(timer);
        this.removeListener('message', onMessage);
      };

      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('文件 hash 校验超时'));
      }, timeoutMs);

      this.on('message', onMessage);

      if (!this.send({ type: 'verify-file-hash', hash: fileHash })) {
        cleanup();
        reject(new Error('发送文件 hash 校验请求失败'));
      }
    });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }
}

module.exports = SyncClient;
