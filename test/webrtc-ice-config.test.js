const {
  buildWebRTCIceServers,
  normalizeStunServerInput
} = require('../src/webrtc-ice-config');

describe('WebRTC ICE config', () => {
  describe('normalizeStunServerInput', () => {
    test('未传入地址时返回 Cloudflare 默认 STUN 配置', () => {
      expect(normalizeStunServerInput()).toEqual({
        host: 'stun.cloudflare.com',
        port: 3478
      });
    });

    test('传入自定义 host 和 port 时返回规范化结果', () => {
      expect(normalizeStunServerInput({
        host: 'stun.example.com',
        port: '5349'
      })).toEqual({
        host: 'stun.example.com',
        port: 5349
      });
    });

    test('传入 stun url 字符串时正确解析 host 和 port', () => {
      expect(normalizeStunServerInput('stun:webrtc.example.com:1234')).toEqual({
        host: 'webrtc.example.com',
        port: 1234
      });
    });

    test('传入不带端口的 stun url 时使用默认端口', () => {
      expect(normalizeStunServerInput('stun:webrtc.example.com')).toEqual({
        host: 'webrtc.example.com',
        port: 3478
      });
    });

    test('传入无效 host 时抛出错误', () => {
      expect(() => normalizeStunServerInput({ host: '   ', port: 3478 })).toThrow('STUN 服务器地址无效');
    });

    test('传入无效 port 时抛出错误', () => {
      expect(() => normalizeStunServerInput({ host: 'stun.example.com', port: 70000 })).toThrow('STUN 服务器端口无效');
    });
  });

  describe('buildWebRTCIceServers', () => {
    test('默认只返回 Cloudflare STUN，不包含 TURN', () => {
      expect(buildWebRTCIceServers()).toEqual([
        {
          urls: ['stun:stun.cloudflare.com:3478']
        }
      ]);
    });

    test('返回自定义 STUN server 配置', () => {
      expect(buildWebRTCIceServers({
        host: 'stun.example.com',
        port: 5349
      })).toEqual([
        {
          urls: ['stun:stun.example.com:5349']
        }
      ]);
    });

    test('接受数组并为每台服务器生成一条 iceServers', () => {
      expect(buildWebRTCIceServers([
        { host: 'stun.miwifi.com', port: 3478 },
        { host: 'stun.chat.bilibili.com', port: 3478 },
        { host: 'stun.l.google.com', port: 19302 }
      ])).toEqual([
        { urls: ['stun:stun.miwifi.com:3478'] },
        { urls: ['stun:stun.chat.bilibili.com:3478'] },
        { urls: ['stun:stun.l.google.com:19302'] }
      ]);
    });

    test('数组中的重复服务器只保留一条', () => {
      expect(buildWebRTCIceServers([
        { host: 'stun.miwifi.com', port: 3478 },
        { host: 'stun.miwifi.com', port: 3478 }
      ])).toEqual([
        { urls: ['stun:stun.miwifi.com:3478'] }
      ]);
    });

    test('数组中的非法条目被跳过且不影响其它条目', () => {
      expect(buildWebRTCIceServers([
        null,
        '',
        { host: '   ', port: 3478 },
        { host: 'stun.bad.com', port: 70000 },
        { host: 'stun.good.com', port: 3478 }
      ])).toEqual([
        { urls: ['stun:stun.good.com:3478'] }
      ]);
    });

    test('数组为空或全部非法时回退到内置默认服务器', () => {
      expect(buildWebRTCIceServers([])).toEqual([
        { urls: ['stun:stun.cloudflare.com:3478'] }
      ]);
      expect(buildWebRTCIceServers([null, { host: '  ' }])).toEqual([
        { urls: ['stun:stun.cloudflare.com:3478'] }
      ]);
    });

    test('接受 stun url 字符串形式的条目', () => {
      expect(buildWebRTCIceServers([
        'stun:stun.a.com:9999',
        'stun.b.com'
      ])).toEqual([
        { urls: ['stun:stun.a.com:9999'] },
        { urls: ['stun:stun.b.com:3478'] }
      ]);
    });
  });
});
