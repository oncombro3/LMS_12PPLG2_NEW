import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { after, test } from 'node:test';
import { hashPassword, verifyPassword } from './auth';
import { connectToDatabase, inMemoryStore } from './db';

process.env.VERCEL = '1';
process.env.NODE_ENV = 'development';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/isolated-test';
process.env.AUTH_SECRET = 'local-only-test-secret-with-more-than-32-characters';

const { createApp } = await import('../server');
const { default: vercelHandler } = await import('../api/index');
const passwordHash = await hashPassword('test-password-123');
const testUserId = `api-test-${Date.now()}`;
inMemoryStore.users.push({
  id: testUserId,
  name: 'API Test User',
  nisn: testUserId,
  nip: '-',
  role: 'student',
  email: 'api-test@example.invalid',
  password: passwordHash,
  status: 'Aktif',
});

const app = await createApp();
delete process.env.MONGODB_URI;
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address !== 'string');
const baseUrl = `http://127.0.0.1:${address.port}`;

const vercelApp = express();
vercelApp.use((req, res) => {
  void vercelHandler(req, res);
});
const vercelServer = vercelApp.listen(0, '127.0.0.1');
await once(vercelServer, 'listening');
const vercelAddress = vercelServer.address();
assert.ok(vercelAddress && typeof vercelAddress !== 'string');
const vercelBaseUrl = `http://127.0.0.1:${vercelAddress.port}`;

after(async () => {
  await Promise.all(
    [server, vercelServer].map(
      (activeServer) =>
        new Promise<void>((resolve, reject) => {
          activeServer.close((error) => (error ? reject(error) : resolve()));
        })
    )
  );
});

test('login protects account APIs and never returns stored password hashes', async () => {
  assert.equal(await verifyPassword('test-password-123', passwordHash), true);
  assert.equal(await verifyPassword('incorrect-password', passwordHash), false);

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  const healthStatus = await health.json();
  assert.equal(healthStatus.database.mode, 'local-json-database');

  const anonymousUsers = await fetch(`${baseUrl}/api/users`);
  assert.equal(anonymousUsers.status, 401);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'student',
      name: 'API Test User',
      identifier: testUserId,
      password: 'test-password-123',
    }),
  });
  assert.equal(login.status, 200);

  const { token } = await login.json();
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/isolated-test';

  const vercelEnvironment = process.env.VERCEL;
  delete process.env.VERCEL;
  try {
    const localHealth = await fetch(`${baseUrl}/api/health`);
    const localStatus = await localHealth.json();
    assert.equal(localStatus.database.mode, 'local-json-database');

    const localUsers = await fetch(`${baseUrl}/api/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(localUsers.status, 200);
  } finally {
    if (vercelEnvironment) process.env.VERCEL = vercelEnvironment;
  }

  const degradedHealth = await fetch(`${baseUrl}/api/health`);
  assert.equal((await degradedHealth.json()).status, 'degraded');
  const unavailableUsers = await fetch(`${baseUrl}/api/users`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(unavailableUsers.status, 503);
  assert.match((await unavailableUsers.json()).error, /data tidak disimpan/i);
  delete process.env.MONGODB_URI;

  const users = await fetch(`${baseUrl}/api/users`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(users.status, 200);
  const roster = await users.json();
  assert.ok(roster.length > 0);
  assert.ok(roster.every((user: Record<string, unknown>) => !('password' in user)));
  assert.equal(roster.find((user: Record<string, unknown>) => user.id === testUserId)?.email, 'api-test@example.invalid');
  const peer = roster.find((user: Record<string, unknown>) => user.id !== testUserId);
  assert.ok(peer && !('email' in peer));

  const forbidden = await fetch(`${baseUrl}/api/users`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Should Not Create',
      email: 'blocked@example.invalid',
      role: 'admin',
    }),
  });
  assert.equal(forbidden.status, 403);

  const previousEnvironment = process.env.NODE_ENV;
  const previousMongoUri = process.env.MONGODB_URI;
  process.env.NODE_ENV = 'production';
  delete process.env.MONGODB_URI;
  await assert.rejects(connectToDatabase(), /MONGODB_URI must be configured/);
  process.env.NODE_ENV = previousEnvironment;
  if (previousMongoUri) process.env.MONGODB_URI = previousMongoUri;
});

test('Vercel rewrite forwards nested API paths to the Express routes', async () => {
  const response = await fetch(`${vercelBaseUrl}/api?__api_path=health`);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.database.mode, 'local-json-database');
});
