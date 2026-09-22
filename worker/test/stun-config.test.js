import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_STUN_HOST,
  DEFAULT_STUN_PORT,
  DEFAULT_STUN_SERVERS,
  normalizeStunServerInput,
  normalizeStunServerList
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

test('normalizeStunServerList falls back to the default list', () => {
  assert.deepEqual(normalizeStunServerList(), DEFAULT_STUN_SERVERS);
  assert.deepEqual(normalizeStunServerList(null), DEFAULT_STUN_SERVERS);
  assert.deepEqual(normalizeStunServerList([]), DEFAULT_STUN_SERVERS);
});

test('normalizeStunServerList keeps array order and normalizes ports', () => {
  assert.deepEqual(normalizeStunServerList([
    { host: 'stun.a.com', port: '3478' },
    { host: 'stun.b.com' }
  ]), [
    { host: 'stun.a.com', port: 3478 },
    { host: 'stun.b.com', port: 3478 }
  ]);
});

test('normalizeStunServerList wraps a single server into an array', () => {
  assert.deepEqual(normalizeStunServerList({ host: 'stun.c.com', port: 1234 }), [
    { host: 'stun.c.com', port: 1234 }
  ]);
});

test('normalizeStunServerList accepts stun url strings', () => {
  assert.deepEqual(normalizeStunServerList(['stun:stun.d.com:9999', 'stun.e.com']), [
    { host: 'stun.d.com', port: 9999 },
    { host: 'stun.e.com', port: 3478 }
  ]);
});

test('normalizeStunServerList skips invalid entries instead of throwing', () => {
  assert.deepEqual(normalizeStunServerList([
    null,
    '',
    { host: '   ' },
    { host: 'stun.bad.com', port: 70000 },
    { host: 'stun.g.com', port: 3478 }
  ]), [
    { host: 'stun.g.com', port: 3478 }
  ]);
});
