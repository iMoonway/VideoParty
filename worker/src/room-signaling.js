function cloneMessage(message) {
  return JSON.parse(JSON.stringify(message));
}

function buildErrorMessage(error) {
  return {
    type: 'error',
    error
  };
}

export class RoomSignalingHub {
  constructor(options = {}) {
    this.host = null;
    this.audience = new Map();
    this.onHostClose = typeof options.onHostClose === 'function' ? options.onHostClose : () => {};
  }

  connect(peer, options = {}) {
    const reconnecting = options.reconnecting === true;

    if (peer.role === 'host') {
      const welcomeMessage = {
        type: 'welcome',
        role: 'host',
        peerId: 'host',
        peers: Array.from(this.audience.keys())
      };
      if (reconnecting) {
        welcomeMessage.resumed = true;
      }

      this.host = peer;
      peer.send(welcomeMessage);
      return;
    }

    this.audience.set(peer.peerId, peer);
    peer.send({
      type: 'welcome',
      role: 'audience',
      peerId: peer.peerId
    });

    if (this.host) {
      this.host.send({
        type: reconnecting ? 'peer-online' : 'peer-joined',
        peerId: peer.peerId
      });
    }
  }

  restore(peer) {
    if (peer.role === 'host') {
      this.host = peer;
      return;
    }

    this.audience.set(peer.peerId, peer);
  }

  disconnect(peerId) {
    if (peerId === 'host') {
      this.host = null;
      return;
    }

    if (this.audience.delete(peerId) && this.host) {
      this.host.send({
        type: 'peer-offline',
        peerId
      });
    }
  }

  handleMessage(sourcePeerId, rawData) {
    const sender = this.getPeer(sourcePeerId);
    if (!sender) {
      return;
    }

    let parsedMessage;
    try {
      parsedMessage = JSON.parse(rawData);
    } catch {
      sender.send(buildErrorMessage('Invalid signaling message JSON'));
      return;
    }

    if (!parsedMessage || typeof parsedMessage.type !== 'string') {
      sender.send(buildErrorMessage('Unsupported signaling message type'));
      return;
    }

    if (sender.role === 'host') {
      this.handleHostMessage(sender, parsedMessage);
      return;
    }

    this.handleAudienceMessage(sender, parsedMessage);
  }

  handleHostMessage(sender, message) {
    if (!['offer', 'ice-candidate', 'close-room'].includes(message.type)) {
      sender.send(buildErrorMessage('Unsupported signaling message type'));
      return;
    }

    if (message.type === 'close-room') {
      this.onHostClose();
      return;
    }

    if (typeof message.targetPeerId !== 'string' || !message.targetPeerId) {
      sender.send(buildErrorMessage('Missing targetPeerId'));
      return;
    }

    const target = this.audience.get(message.targetPeerId);
    if (!target) {
      sender.send(buildErrorMessage('Target peer is not connected'));
      return;
    }

    target.send({
      ...cloneMessage(message),
      sourcePeerId: 'host'
    });
  }

  handleAudienceMessage(sender, message) {
    if (!['answer', 'ice-candidate'].includes(message.type)) {
      sender.send(buildErrorMessage('Unsupported signaling message type'));
      return;
    }

    if (!this.host) {
      sender.send(buildErrorMessage('Host is not connected'));
      return;
    }

    this.host.send({
      ...cloneMessage(message),
      sourcePeerId: sender.peerId,
      targetPeerId: 'host'
    });
  }

  getPeer(peerId) {
    if (peerId === 'host') {
      return this.host;
    }

    return this.audience.get(peerId) || null;
  }
}
