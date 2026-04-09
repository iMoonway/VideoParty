const net = require('net');

class MPVClient {
  constructor() {
    this.socket = null;
    this.requestId = 0;
    this.pendingRequests = new Map();
  }

  connect(host, port) {
    return new Promise((resolve, reject) => {
      if (this.socket) {
        this.socket.destroy();
      }

      const isNamedPipe = typeof port === 'string' && port.startsWith('\\\\.\\pipe\\');
      const connectOptions = isNamedPipe
        ? { path: port }
        : { host, port };

      this.socket = net.createConnection(connectOptions, () => {
        resolve();
      });

      this.socket.on('error', (error) => {
        reject(new Error(`连接 MPV 失败: ${error.message}`));
      });

      this.socket.on('data', (data) => {
        this.handleData(data.toString());
      });
    });
  }

  handleData(data) {
    const lines = data.trim().split('\n');

    for (const line of lines) {
      try {
        const response = JSON.parse(line);
        if (response.rid && this.pendingRequests.has(response.rid)) {
          const { resolve, reject } = this.pendingRequests.get(response.rid);
          this.pendingRequests.delete(response.rid);

          if (response.error) {
            reject(new Error(response.error));
          } else {
            resolve(response.data);
          }
        }
      } catch (e) {
      }
    }
  }

  sendCommand(command, args = []) {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.socket.writable) {
        reject(new Error('未连接到 MPV'));
        return;
      }

      const rid = ++this.requestId;
      this.pendingRequests.set(rid, { resolve, reject });

      const request = JSON.stringify({
        command: command,
        args: args,
        rid: rid
      }) + '\n';

      this.socket.write(request, (err) => {
        if (err) {
          this.pendingRequests.delete(rid);
          reject(err);
        }
      });

      setTimeout(() => {
        if (this.pendingRequests.has(rid)) {
          this.pendingRequests.delete(rid);
          reject(new Error('命令执行超时'));
        }
      }, 5000);
    });
  }

  async loadFile(filePath) {
    return this.sendCommand('loadfile', [filePath, 'replace']);
  }

  async getProperty(propertyName) {
    return this.sendCommand('get_property', [propertyName]);
  }

  async getMediaTitle() {
    try {
      return await this.getProperty('media-title');
    } catch (error) {
      return null;
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.end();
      this.socket = null;
    }
  }
}

module.exports = MPVClient;
