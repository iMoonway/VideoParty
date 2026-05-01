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
  });
});
