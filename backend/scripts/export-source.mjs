import 'dotenv/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

// One-time, read-only source export. No source database driver is shipped in the app.
if (!process.env.SOURCE_DATABASE_URL)
  throw new Error(
    'Set SOURCE_DATABASE_URL for the source PostgreSQL database.',
  );
const output = resolve(process.argv[2] || 'exports/source.json');
const tables = {
  user: 'User',
  vendorProfile: 'VendorProfile',
  listing: 'Listing',
  availabilitySlot: 'AvailabilitySlot',
  booking: 'Booking',
  payment: 'Payment',
  review: 'Review',
  message: 'Message',
  panda: 'Panda',
};
const entries = Object.entries(tables).map(
  ([key, table]) =>
    `'${key}', COALESCE((SELECT json_agg(t) FROM "${table}" t), '[]'::json)`,
);
const sql = `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL TIME ZONE 'UTC'; SELECT json_build_object(${entries.join(', ')}); COMMIT;`;
const { stdout } = await promisify(execFile)(
  process.env.PSQL_BINARY || 'psql',
  [
    '--no-psqlrc',
    '--no-password',
    '--quiet',
    '--tuples-only',
    '--no-align',
    '--set',
    'ON_ERROR_STOP=1',
    '--command',
    sql,
  ],
  {
    env: { ...process.env, PGDATABASE: process.env.SOURCE_DATABASE_URL, PGCLIENTENCODING: 'UTF8' },
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
  },
);
const snapshot = JSON.parse(stdout.trim());
await mkdir(dirname(output), { recursive: true });
// Never overwrite an existing snapshot.
await writeFile(output, JSON.stringify(snapshot), { flag: 'wx', mode: 0o600 });
console.log(
  `Export saved to ${output}. Keep this file private; it contains KYC and account data.`,
);
