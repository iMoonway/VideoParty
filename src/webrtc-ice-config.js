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

/**
 * 构造 RTCPeerConnection 的 iceServers。
 *
 * 输入由 Worker 下发，可能是数组（推荐）、单个对象 / 字符串，也可能是空值。
 * 这里只做「规范化 + 去重」，**不追加任何内置服务器**：STUN 配置的唯一来源是 Worker，
 * 避免出现「下发的是一套、实际用的是另一套」这种难以排查的情况。
 */
function buildWebRTCIceServers(stunServers) {
  const buildDefault = () => {
    const fallback = normalizeStunServerInput();
    return [{ urls: [`stun:${fallback.host}:${fallback.port}`] }];
  };

  // 完全没有下发内容时直接用内置默认值
  if (stunServers === undefined || stunServers === null || stunServers === '') {
    return buildDefault();
  }

  const items = Array.isArray(stunServers) ? stunServers : [stunServers];
  const seen = new Set();
  const result = [];

  for (const item of items) {
    // 空条目直接跳过；否则 normalizeStunServerInput(null) 会被当成“使用默认值”，
    // 从而把 Cloudflare 塞进列表里
    if (!item) {
      continue;
    }

    let normalized;

    try {
      normalized = normalizeStunServerInput(item);
    } catch {
      // 单条非法不影响其它条目
      continue;
    }

    const url = `stun:${normalized.host}:${normalized.port}`;

    if (seen.has(url)) {
      continue;
    }

    seen.add(url);
    result.push({ urls: [url] });
  }

  // 下发内容全部非法时，退回内置默认值，保证至少有一个服务器可用
  if (result.length === 0) {
    return buildDefault();
  }

  return result;
}

module.exports = {
  DEFAULT_STUN_HOST,
  DEFAULT_STUN_PORT,
  normalizeStunServerInput,
  buildWebRTCIceServers
};
