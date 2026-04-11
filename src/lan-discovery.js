const dgram = require('dgram');
const os = require('os');
const EventEmitter = require('events');

const MAGIC = 'VPARTY01';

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

class LANDiscovery extends EventEmitter {
  constructor(options = {}) {
    super();
    this.port = options.port || 19876;
    this.name = options.name || os.hostname();
    this.serverPort = options.serverPort || 0;
    this.interval = options.interval || 3000;

    this.broadcasterSocket = null;
    this.listenerSocket = null;
    this.broadcasting = false;
    this.listening = false;
    this.broadcastTimer = null;
  }

  startBroadcasting(callback) {
    if (this.broadcasting) return;

    this.broadcasterSocket = dgram.createSocket('udp4');
    this.broadcasterSocket.bind(() => {
      this.broadcasterSocket.setBroadcast(true);
      this.broadcasting = true;

      const sendBroadcast = () => {
        const payload = JSON.stringify({
          magic: MAGIC,
          ts: Date.now(),
          name: this.name,
          port: this.serverPort,
          addr: getLocalAddresses()
        });
        const msg = Buffer.from(payload);
        this.broadcasterSocket.send(msg, 0, msg.length, this.port, '255.255.255.255');
      };

      sendBroadcast();
      this.broadcastTimer = setInterval(sendBroadcast, this.interval);

      if (callback) callback();
    });
  }

  stopBroadcasting() {
    if (this.broadcastTimer) {
      clearInterval(this.broadcastTimer);
      this.broadcastTimer = null;
    }

    if (this.broadcasterSocket) {
      this.broadcasterSocket.close();
      this.broadcasterSocket = null;
    }
    this.broadcasting = false;
  }

  startListening(callback) {
    if (this.listening) {
      if (callback) callback();
      return;
    }

    this.listenerSocket = dgram.createSocket('udp4');

    this.listenerSocket.on('message', (msg, rinfo) => {
      let data;
      try {
        data = JSON.parse(msg.toString());
      } catch {
        return;
      }

      if (data.magic !== MAGIC) return;

      this.emit('peer-found', {
        name: data.name,
        port: data.port,
        address: rinfo.address,
        ts: data.ts,
        addr: data.addr || []
      });
    });

    this.listenerSocket.bind(this.port, () => {
      this.listening = true;
      if (callback) callback();
    });
  }

  stopListening() {
    if (this.listenerSocket) {
      this.listenerSocket.close();
      this.listenerSocket = null;
    }
    this.listening = false;
  }

  stop(callback) {
    this.stopBroadcasting();
    this.stopListening();
    if (callback) callback();
  }
}

module.exports = LANDiscovery;
