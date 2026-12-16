import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseService } from '../dist/database/database.service.js';
import { PandasService } from '../dist/pandas/pandas.service.js';

// Use the configured Atlas cluster with a new, owned database. Never run
// destructive fixture checks or browser data against the application database.
if (!process.env.MONGODB_URI?.startsWith('mongodb+srv://')) throw new Error('Configure the Atlas MONGODB_URI in backend/.env first.');
const databaseName = `mangalam_qa_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
const runId = randomUUID();
process.env.MONGODB_DB = databaseName;
process.env.NODE_ENV = 'test';
const db = new DatabaseService();
const children = [];
const stateFile = new URL('../.test-data/atlas-session.json', import.meta.url);
const stopFile = new URL(`../.test-data/atlas-stop-${runId}`, import.meta.url);
let initialized = false;
async function run(args, options = {}) {
  const child = spawn(process.execPath, args, { windowsHide: true, stdio: 'inherit', env: { ...process.env, TEST_MONGODB_URI: process.env.MONGODB_URI, TEST_MONGODB_DB: databaseName }, ...options });
  children.push(child);
  const [code] = await once(child, 'exit');
  assert.equal(code, 0, `Command failed: ${args.join(' ')}`);
}
async function start(args, env, cwd, readyUrl) {
  const child = spawn(process.execPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env }, cwd });
  children.push(child);
  let output = '';
  child.stdout.on('data', data => { output = (output + data).slice(-8000); });
  child.stderr.on('data', data => { output = (output + data).slice(-8000); });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`Server stopped: ${output}`);
    try { if ((await fetch(readyUrl, { signal: AbortSignal.timeout(1000) })).ok) return child; } catch {}
    await delay(250);
  }
  throw new Error(`Server startup timed out: ${output}`);
}
try {
  await db.client.connect();
  assert.equal((await db.database.listCollections().toArray()).length, 0);
  initialized = true;
  await db.onModuleInit();
  console.log(`Testing configured Atlas cluster in disposable database ${databaseName}.`);
  await run(['--test', '--test-concurrency=1', 'test/database-module.e2e.mjs', 'test/panda-flows.e2e.mjs', 'test/panda-registration-performance.e2e.mjs', 'test/atlas-regressions.e2e.mjs']);
  if (process.argv.includes('--keep-open')) {
    const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
    const vendorPhone = '9878000001';
    const customerPhone = '9878000002';
    const adminPhone = '9878000003';
    const user = await db.user.insert({ data: { phone: vendorPhone, role: 'VENDOR', name: 'QA Panda' } });
    const panda = await new PandasService(db).create(user.id, { phone: vendorPhone, name: 'QA Panda', bio: 'QA test profile for MongoDB verification.', photoUrl: image, identityDocument: image, experience: 0, languages: ['Hindi'], specialities: ['Mundan Pooja'], dateOfBirth: '1990-01-01', address: 'QA test address in Vindhyachal', identityType: 'AADHAAR', identityLastFour: '1234' });
    await db.vendorProfile.update({ filter: { id: panda.vendorId }, data: { verificationStatus: 'VERIFIED' } });
    await db.user.insert({ data: { phone: adminPhone, role: 'ADMIN', name: 'QA Admin' } });
    await start(['dist/main.js'], { PORT: '3001' }, new URL('../', import.meta.url), 'http://localhost:3001/api');
    await start(['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3000'], { NODE_ENV: 'production' }, new URL('../../frontend/', import.meta.url), 'http://localhost:3000');
    await mkdir(new URL('../.test-data/', import.meta.url), { recursive: true });
    const session = { runId, databaseName, apiBase: 'http://localhost:3001/api', frontendBase: 'http://localhost:3000', vendorPhone, customerPhone, adminPhone, pandaId: panda.id, vendorId: panda.vendorId, stopFile: stopFile.pathname };
    await writeFile(stateFile, JSON.stringify(session, null, 2));
    console.log(JSON.stringify(session));
    console.log('Atlas-backed browser preview ready. Create the stopFile to clean up.');
    for (;;) {
      try { await readFile(stopFile); break; } catch (error) { if (error.code !== 'ENOENT') throw error; }
      await delay(1000);
    }
  }
} finally {
  for (const child of children) if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit'); child.kill(); await exited;
  }
  // This exact random name was created by this run, and was verified empty
  // before setup. The configured application database is never selected here.
  if (initialized) { assert.equal(db.database.databaseName, databaseName); await db.database.dropDatabase(); console.log('Removed this run\'s disposable Atlas database.'); }
  await db.onModuleDestroy();
  await unlink(stopFile).catch(() => {});
  await unlink(stateFile).catch(() => {});
}
