const { buildWebRTCIceServers } = require('./webrtc-ice-config');

function attachMessageHandler(channel, onMessage) {
  if (!channel || typeof onMessage !== 'function') {
    return;
  }

  channel.onmessage = (event) => {
    if (!event || typeof event.data !== 'string') {
      return;
    }

    try {
      onMessage(JSON.parse(event.data));
    } catch {}
  };
}

function createWebRTCTestClient(options = {}) {
  const peerConnectionFactory = options.peerConnectionFactory;
  if (typeof peerConnectionFactory !== 'function') {
    throw new Error('peerConnectionFactory 必须是函数');
  }

  const peerConnection = peerConnectionFactory({
    iceServers: buildWebRTCIceServers(options.stunServer)
  });

  const channel = peerConnection.createDataChannel('videoparty-sync');
  attachMessageHandler(channel, options.onMessage);

  peerConnection.ondatachannel = (event) => {
    if (!event || !event.channel) {
      return;
    }

    attachMessageHandler(event.channel, options.onMessage);
  };

  return {
    peerConnection,
    channel,
    async sendSyncMessage(message) {
      channel.send(JSON.stringify(message));
    },
    close() {
      if (typeof peerConnection.close === 'function') {
        peerConnection.close();
      }
    }
  };
}

function relayIceCandidate(sourceClient, targetClient) {
  sourceClient.peerConnection.onicecandidate = async (event) => {
    if (!event || !event.candidate) {
      return;
    }

    await targetClient.peerConnection.addIceCandidate(event.candidate);
  };
}

async function connectWebRTCTestClients(offererClient, answererClient) {
  if (!offererClient || !answererClient) {
    throw new Error('offererClient 和 answererClient 不能为空');
  }

  relayIceCandidate(offererClient, answererClient);
  relayIceCandidate(answererClient, offererClient);

  const offer = await offererClient.peerConnection.createOffer();
  await offererClient.peerConnection.setLocalDescription(offer);
  await answererClient.peerConnection.setRemoteDescription(offer);

  const answer = await answererClient.peerConnection.createAnswer();
  await answererClient.peerConnection.setLocalDescription(answer);
  await offererClient.peerConnection.setRemoteDescription(answer);

  return {
    offer,
    answer
  };
}

module.exports = {
  createWebRTCTestClient,
  connectWebRTCTestClients
};
