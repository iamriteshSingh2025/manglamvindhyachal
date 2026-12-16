import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { NestFactory } from '@nestjs/core';

if (!process.env.TEST_MONGODB_URI || !process.env.TEST_MONGODB_DB)
  throw new Error('Run through the isolated MongoDB test runner.');
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
process.env.MONGODB_DB = process.env.TEST_MONGODB_DB;
const { AppModule } = await import('../dist/app.module.js');
const { DatabaseService } =
  await import('../dist/database/database.service.js');

test(
  'production frontend routes, profile pages and assets render alongside the MongoDB API',
  { timeout: 60000 },
  async () => {
    const app = await NestFactory.create(AppModule, { logger: false });
    let frontend;
    try {
      app.setGlobalPrefix('api');
      await app.listen(0, '127.0.0.1');
      const db = app.get(DatabaseService);
      const user = await db.user.insert({
        data: { phone: '9000000088', name: 'Smoke Panda', role: 'VENDOR' },
      });
      const vendor = await db.vendorProfile.insert({
        data: {
          userId: user.id,
          languages: ['Hindi'],
          specializations: ['Mundan'],
          verificationStatus: 'VERIFIED',
        },
      });
      await db.panda.insert({
        data: {
          vendorId: vendor.id,
          name: 'Smoke Panda',
          phone: user.phone,
          photoUrl: '/test.png',
          languages: ['Hindi'],
          specialities: ['Mundan'],
        },
      });
      const socket = createServer();
      socket.listen(0, '127.0.0.1');
      await once(socket, 'listening');
      const port = socket.address().port;
      await new Promise((resolve) => socket.close(resolve));
      frontend = spawn(
        process.execPath,
        [
          'node_modules/next/dist/bin/next',
          'start',
          '--hostname',
          '127.0.0.1',
          '--port',
          String(port),
        ],
        {
          cwd: new URL('../../frontend/', import.meta.url),
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      let output = '';
      frontend.stdout.on('data', (data) => {
        output += data;
      });
      frontend.stderr.on('data', (data) => {
        output += data;
      });
      const base = `http://127.0.0.1:${port}`;
      for (let attempt = 0; ; attempt++) {
        if (frontend.exitCode != null) throw new Error(output);
        try {
          if ((await fetch(base, { signal: AbortSignal.timeout(1000) })).ok)
            break;
        } catch {}
        if (attempt > 60)
          throw new Error(`Frontend startup timed out: ${output}`);
        await delay(250);
      }
      const check = spawn(process.execPath, ['scripts/smoke.mjs'], {
        cwd: new URL('../../frontend/', import.meta.url),
        windowsHide: true,
        stdio: 'inherit',
        env: {
          ...process.env,
          FRONTEND_URL: base,
          API_URL: `http://127.0.0.1:${app.getHttpServer().address().port}/api`,
        },
      });
      const [code] = await once(check, 'exit');
      assert.equal(code, 0);
    } finally {
      if (frontend && frontend.exitCode == null) {
        const exited = once(frontend, 'exit');
        frontend.kill();
        await exited;
      }
      await app.close();
    }
  },
);
