export const DEFAULT_STUN_HOST = 'stun.cloudflare.com';
export const DEFAULT_STUN_PORT = 3478;

function parsePort(value) {
  if (value === undefined || value === null || value === '') {
    return DEFAULT_STUN_PORT;
  }

  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('STUN server port is invalid');
  }

  return port;
}

export function normalizeStunServerInput(input) {
  if (input === undefined || input === null || input === '') {
    return {
      host: DEFAULT_STUN_HOST,
      port: DEFAULT_STUN_PORT
    };
  }

  const host = typeof input.host === 'string' ? input.host.trim() : '';
  if (!host) {
    throw new Error('STUN server host is invalid');
  }

  return {
    host,
    port: parsePort(input.port)
  };
}
