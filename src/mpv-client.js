const net = require('net');

class MPVClient {
  constructor() {
    this.socket = null;
    this.requestId = 0;
    this.pendingRequests = new Map();
    this.responseBuffer = '';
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

      this.socket.on('close', () => {
        this.rejectAllPendingRequests(new Error('MPV 连接已关闭'));
      });
    });
  }

  handleData(data) {
    this.responseBuffer += data;
    const lines = this.responseBuffer.split('\n');
    this.responseBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        continue;
      }

      try {
        const response = JSON.parse(trimmedLine);
        const responseRequestId = response.request_id || response.rid;

        if (responseRequestId && this.pendingRequests.has(responseRequestId)) {
          const { resolve, reject, timeoutId } = this.pendingRequests.get(responseRequestId);
          this.pendingRequests.delete(responseRequestId);
          clearTimeout(timeoutId);

          if (response.error && response.error !== 'success') {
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

      const requestId = ++this.requestId;
      const timeoutId = setTimeout(() => {
        if (this.pendingRequests.has(requestId)) {
          this.pendingRequests.delete(requestId);
          reject(new Error('命令执行超时'));
        }
      }, 5000);
      this.pendingRequests.set(requestId, { resolve, reject, timeoutId });

      const request = JSON.stringify({
        command: [command, ...args],
        request_id: requestId
      }) + '\n';

      this.socket.write(request, (err) => {
        if (err) {
          if (this.pendingRequests.has(requestId)) {
            const pendingRequest = this.pendingRequests.get(requestId);
            clearTimeout(pendingRequest.timeoutId);
            this.pendingRequests.delete(requestId);
          }
          reject(err);
        }
      });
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

  rejectAllPendingRequests(error) {
    for (const [requestId, pendingRequest] of this.pendingRequests.entries()) {
      clearTimeout(pendingRequest.timeoutId);
      pendingRequest.reject(error);
      this.pendingRequests.delete(requestId);
    }
  }

  disconnect() {
    if (this.socket) {
      this.rejectAllPendingRequests(new Error('MPV 连接已断开'));
      this.socket.end();
      this.socket = null;
    }

    this.responseBuffer = '';
  }
}

module.exports = MPVClient;
