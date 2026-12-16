import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { MongoClient } from 'mongodb';

// Always starts a fresh local server. No application/production URI is consumed.
const directory = await mkdtemp(join(tmpdir(), 'mangalam-mongo-test-'));
const socket = createServer();
socket.listen(0, '127.0.0.1');
await once(socket, 'listening');
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const binary =
  process.env.MONGOD_BINARY ||
  (process.platform === 'win32'
    ? 'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe'
    : 'mongod');
const server = spawn(
  binary,
  [
    '--dbpath',
    directory,
    '--port',
    String(port),
    '--bind_ip',
    '127.0.0.1',
    '--replSet',
    'test-rs',
    '--oplogSize',
    '32',
  ],
  { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
);
let log = '';
let spawnError;
server.on('error', (error) => {
  spawnError = error;
});
server.stdout.on('data', (data) => {
  log = (log + data).slice(-12000);
});
server.stderr.on('data', (data) => {
  log = (log + data).slice(-12000);
});
const direct = new MongoClient(
  `mongodb://127.0.0.1:${port}/?directConnection=true`,
  { serverSelectionTimeoutMS: 500 },
);
let child;
try {
  for (let attempt = 0; ; attempt++) {
    if (spawnError)
      throw new Error(
        'mongod could not start. Install MongoDB Server or set MONGOD_BINARY.',
        { cause: spawnError },
      );
    if (server.exitCode != null) throw new Error(`mongod stopped: ${log}`);
    try {
      await direct.connect();
      await direct.db('admin').command({ ping: 1 });
      break;
    } catch {
      if (attempt > 60) throw new Error(`mongod startup timeout: ${log}`);
      await delay(250);
    }
  }
  await direct
    .db('admin')
    .command({
      replSetInitiate: {
        _id: 'test-rs',
        members: [{ _id: 0, host: `127.0.0.1:${port}` }],
      },
    });
  for (let attempt = 0; ; attempt++) {
    if ((await direct.db('admin').command({ hello: 1 })).isWritablePrimary)
      break;
    if (attempt > 100) throw new Error('Replica set did not elect a primary.');
    await delay(250);
  }
  const uri = `mongodb://127.0.0.1:${port}/mangalam_test?replicaSet=test-rs`;
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = 'mangalam_test';
  const { DatabaseService } =
    await import('../dist/database/database.service.js');
  const db = new DatabaseService();
  await db.onModuleInit();
  await db.onModuleDestroy();
  console.log('Testing against an isolated MongoDB replica set.');
  const files = [
    'test/database-module.e2e.mjs',
    'test/panda-flows.e2e.mjs',
    'test/panda-registration-performance.e2e.mjs',
    'test/mongodb-integrity.e2e.mjs',
  ];
  if (process.argv.includes('--frontend'))
    files.push('test/frontend-smoke.e2e.mjs');
  child = spawn(
    process.execPath,
    ['--test', '--test-concurrency=1', ...files],
    {
      windowsHide: true,
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        TEST_MONGODB_URI: uri,
        TEST_MONGODB_DB: 'mangalam_test',
      },
    },
  );
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
} finally {
  child?.kill();
  try {
    await direct.db('admin').command({ shutdown: 1, force: true });
  } catch {
    /* shutdown closes the socket */
  }
  await direct.close();
  if (server.exitCode == null && !spawnError) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
  // The path is created above by mkdtemp, never derived from user configuration.
  await rm(directory, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
