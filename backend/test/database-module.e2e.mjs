import 'dotenv/config';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';

if (!process.env.TEST_MONGODB_URI || !process.env.TEST_MONGODB_DB) {
  throw new Error(
    'Set TEST_MONGODB_URI and TEST_MONGODB_DB to an isolated MongoDB test database.',
  );
}
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
process.env.MONGODB_DB = process.env.TEST_MONGODB_DB;
const { AppModule } = await import('../dist/app.module.js');
const { DatabaseService } =
  await import('../dist/database/database.service.js');

test('all application modules resolve a single database pool and the API starts', async () => {
  const start = performance.now();
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    console.log(
      `Backend startup with shared MongoDB pool: ${Math.round(performance.now() - start)} ms`,
    );
    const clients = app.get(DatabaseService, { each: true });
    assert.equal(
      clients.length,
      1,
      'Feature modules must not provide their own DatabaseService',
    );
    const port = app.getHttpServer().address().port;
    const response = await fetch(`http://127.0.0.1:${port}/api/pandas`, {
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, 200);
    assert.ok(Array.isArray(await response.json()));
  } finally {
    await app.close();
  }
});
