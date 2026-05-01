const http = require('http');
const WebSocket = require('ws');
const EventEmitter = require('events');

class SyncServer extends EventEmitter {
  constructor(options = {}) {
    super();
    this.port = options.port || 0;
    this.hostFileHash = typeof options.hostFileHash === 'string' && options.hostFileHash ? options.hostFileHash : null;
    this.server = null;
    this.wss = null;
    this.clients = new Map();
    this.clientIdCounter = 0;
    this.listening = false;
  }

  setHostFileHash(fileHash) {
    this.hostFileHash = typeof fileHash === 'string' && fileHash ? fileHash : null;
  }

  buildHashVerifyResult(clientHash) {
    if (!this.hostFileHash) {
      return {
        type: 'verify-file-hash-result',
        matched: false,
        reason: 'host_hash_missing'
      };
    }

    if (typeof clientHash !== 'string' || !clientHash) {
      return {
        type: 'verify-file-hash-result',
        matched: false,
        reason: 'invalid_client_hash'
      };
    }

    const matched = clientHash === this.hostFileHash;
    return {
      type: 'verify-file-hash-result',
      matched,
      reason: matched ? null : 'hash_mismatch'
    };
  }

  start(callback) {
    this.server = http.createServer();
    this.wss = new WebSocket.Server({ server: this.server });

    this.wss.on('connection', (ws) => {
      const clientId = ++this.clientIdCounter;
      this.clients.set(clientId, ws);

      this.emit('client-joined', clientId);

      ws.on('message', (data) => {
        let msg;
        try {
          msg = JSON.parse(data.toString());
        } catch {
          return;
        }

        if (msg.type === 'ping') {
          const pong = JSON.stringify({ type: 'pong', ts: msg.ts, serverTs: Date.now() });
          ws.send(pong);
          return;
        }

        if (msg.type === 'verify-file-hash') {
          const result = this.buildHashVerifyResult(msg.hash);
          ws.send(JSON.stringify(result));
          return;
        }

        this.emit('message', clientId, msg);

        for (const [id, client] of this.clients) {
          if (id !== clientId && client.readyState === WebSocket.OPEN) {
            client.send(data.toString());
          }
        }
      });

      ws.on('close', () => {
        this.clients.delete(clientId);
        this.emit('client-left', clientId);
      });
    });

    this.server.listen(this.port, '0.0.0.0', () => {
      this.port = this.server.address().port;
      this.listening = true;
      if (callback) callback();
    });
  }

  get clientCount() {
    return this.clients.size;
  }

  broadcast(data) {
    const msg = typeof data === 'string' ? data : JSON.stringify(data);
    for (const [, client] of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
  }

  destroy(callback) {
    for (const [, client] of this.clients) {
      client.close();
    }
    this.clients.clear();

    if (this.wss) {
      this.wss.close();
    }

    if (this.server) {
      this.server.close(() => {
        this.listening = false;
        this.server = null;
        this.wss = null;
        if (callback) callback();
      });
    } else {
      this.listening = false;
      if (callback) callback();
    }
  }
}

module.exports = SyncServer;
