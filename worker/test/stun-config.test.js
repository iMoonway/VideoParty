import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_STUN_HOST,
  DEFAULT_STUN_PORT,
  normalizeStunServerInput
} from '../src/stun-config.js';

test('normalizeStunServerInput uses Cloudflare by default', () => {
  assert.deepEqual(normalizeStunServerInput(), {
    host: DEFAULT_STUN_HOST,
    port: DEFAULT_STUN_PORT
  });
});

test('normalizeStunServerInput accepts a custom host and port', () => {
  assert.deepEqual(normalizeStunServerInput({
    host: 'stun.example.com',
    port: '5349'
  }), {
    host: 'stun.example.com',
    port: 5349
  });
});

test('normalizeStunServerInput rejects invalid host', () => {
  assert.throws(() => normalizeStunServerInput({ host: '   ', port: 3478 }), /STUN server host is invalid/);
});

test('normalizeStunServerInput rejects invalid port', () => {
  assert.throws(() => normalizeStunServerInput({ host: 'stun.example.com', port: 70000 }), /STUN server port is invalid/);
});
