export const DEFAULT_STUN_HOST = 'stun.cloudflare.com';
export const DEFAULT_STUN_PORT = 3478;

/**
 * 下发给客户端的默认 STUN 服务器列表。
 *
 * 为什么是列表：单一 STUN 服务器一旦在当前网络下不可用，客户端就拿不到任何公网候选
 * （srflx=0），跨网络的 WebRTC 必然连不上。实测 stun.cloudflare.com 在部分国内网络下
 * （Chromium 内置解析器 + IPv6 路径）拿不到 srflx，而下面几个能 40~60ms 内返回。
 *
 * 客户端会把列表中的所有服务器并行查询，因此多列几个的代价只是多几条重复的 srflx 候选，
 * 却能把「单一 STUN 挂掉」这一类失败整体消除。
 */
export const DEFAULT_STUN_SERVERS = [
  { host: 'stun.miwifi.com', port: 3478 },
  { host: 'stun.chat.bilibili.com', port: 3478 },
  { host: 'stun.cloudflare.com', port: 3478 },
  { host: 'stun.l.google.com', port: 19302 }
];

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

function parseStunUrlString(value) {
  const trimmed = value.trim();
  const withoutScheme = trimmed.toLowerCase().startsWith('stun:') ? trimmed.slice(5) : trimmed;
  const parts = withoutScheme.split(':');
  const host = (parts[0] || '').trim();

  if (!host) {
    return null;
  }

  const portText = parts.length > 1 ? parts[parts.length - 1].trim() : '';
  return { host, port: parsePort(portText) };
}

/**
 * 规范化 STUN 服务器列表。
 *
 * 接受：数组、单个对象 `{host, port}`、字符串 `stun:host:port`。
 * 非法条目直接跳过；若一个有效条目都没有，则回退到 DEFAULT_STUN_SERVERS。
 * 这里刻意不抛错——下发配置失败不应该连带把建房流程也弄挂。
 */
export function normalizeStunServerList(input) {
  const items = Array.isArray(input)
    ? input
    : (input === undefined || input === null || input === '' ? [] : [input]);
  const result = [];

  for (const item of items) {
    if (!item) {
      continue;
    }

    try {
      if (typeof item === 'string') {
        const parsed = parseStunUrlString(item);
        if (parsed) {
          result.push(parsed);
        }
        continue;
      }

      if (typeof item === 'object' && typeof item.host === 'string' && item.host.trim()) {
        result.push({ host: item.host.trim(), port: parsePort(item.port) });
      }
    } catch {
      // 单个条目非法不影响整体
    }
  }

  if (result.length === 0) {
    return DEFAULT_STUN_SERVERS.map((server) => ({ ...server }));
  }

  return result;
}
