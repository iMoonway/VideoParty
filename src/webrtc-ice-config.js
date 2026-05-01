const DEFAULT_STUN_HOST = 'stun.cloudflare.com';
const DEFAULT_STUN_PORT = 3478;

function parsePort(value) {
  if (value === undefined || value === null || value === '') {
    return DEFAULT_STUN_PORT;
  }

  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('STUN 服务器端口无效');
  }

  return port;
}

function parseStunUrl(value) {
  const trimmedValue = typeof value === 'string' ? value.trim() : '';
  const normalizedValue = trimmedValue.toLowerCase().startsWith('stun:') ? trimmedValue.slice(5) : trimmedValue;
  const parts = normalizedValue.split(':');
  const host = (parts[0] || '').trim();
  const port = parts.length > 1 ? parts[parts.length - 1].trim() : '';

  return {
    host,
    port
  };
}

function normalizeStunServerInput(input) {
  if (input === undefined || input === null || input === '') {
    return {
      host: DEFAULT_STUN_HOST,
      port: DEFAULT_STUN_PORT
    };
  }

  let host;
  let port;

  if (typeof input === 'string') {
    const parsed = parseStunUrl(input);
    host = parsed.host;
    port = parsed.port;
  } else if (typeof input === 'object') {
    host = typeof input.host === 'string' ? input.host.trim() : '';
    port = input.port;
  }

  if (!host) {
    throw new Error('STUN 服务器地址无效');
  }

  return {
    host,
    port: parsePort(port)
  };
}

function buildWebRTCIceServers(stunServer) {
  const normalized = normalizeStunServerInput(stunServer);
  return [
    {
      urls: [`stun:${normalized.host}:${normalized.port}`]
    }
  ];
}

module.exports = {
  DEFAULT_STUN_HOST,
  DEFAULT_STUN_PORT,
  normalizeStunServerInput,
  buildWebRTCIceServers
};
