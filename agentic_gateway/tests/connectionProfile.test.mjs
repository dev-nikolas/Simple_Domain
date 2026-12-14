import test from 'node:test';
import assert from 'node:assert/strict';
import { ConnectionProfileService } from '../services/connection/connectionProfileService.mjs';

test('ConnectionProfileService - soporta local_network y vps_ssh', () => {
  const svc = new ConnectionProfileService();
  const local = svc.updateProfile({ mode: 'local_network', localUrl: 'http://192.168.1.50:3001' });
  assert.equal(local.ok, true);
  assert.equal(local.profile.mode, 'local_network');

  const vps = svc.updateProfile({
    mode: 'vps_ssh',
    vpsHost: 'ai.miempresa.com',
    sshUser: 'deploy',
    sshPort: 2222,
    sshKeyFingerprint: 'SHA256:abc123',
  });
  assert.equal(vps.ok, true);
  assert.equal(vps.profile.mode, 'vps_ssh');
  assert.equal(vps.profile.sshPort, 2222);
});

test('ConnectionProfileService - rechaza 400 si payload incluye llave privada PEM', () => {
  const svc = new ConnectionProfileService();
  const res = svc.updateProfile({
    mode: 'vps_ssh',
    vpsHost: 'ai.miempresa.com',
    sshKeyPath: '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----',
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 400);
});

test('ConnectionProfileService - probe transiciona a connected o disconnected ante timeout', async () => {
  const svc = new ConnectionProfileService();
  svc.updateProfile({ mode: 'local_network', localUrl: 'http://127.0.0.1:3001' });

  const okProfile = await svc.probe({
    fetchImpl: async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }),
  });
  assert.equal(okProfile.status, 'connected');
  assert.equal(okProfile.reconnectAttempts, 0);

  const failProfile = await svc.probe({
    fetchImpl: async () => {
      throw new Error('Request timed out');
    },
  });
  assert.equal(failProfile.status, 'disconnected');
  assert.equal(failProfile.reconnectAttempts, 1);
  assert.ok(failProfile.recoverySteps.length > 0);
});
