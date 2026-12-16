import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { DatabaseService } from '../dist/database/database.service.js';
import { modelDefinitions } from '../dist/database/models.js';

const dateFields = {
  user: ['createdAt', 'updatedAt'],
  vendorProfile: ['dateOfBirth', 'createdAt', 'updatedAt'],
  listing: ['createdAt', 'updatedAt'],
  availabilitySlot: ['date', 'startTime', 'endTime', 'createdAt'],
  booking: ['scheduledDate', 'createdAt', 'updatedAt'],
  payment: ['createdAt', 'updatedAt'],
  review: ['createdAt'],
  message: ['createdAt'],
  panda: ['createdAt', 'updatedAt'],
};

export function normalizeSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot))
    throw new Error(
      'Snapshot must be an object containing all nine model arrays.',
    );
  const result = {};
  for (const name of Object.keys(snapshot))
    if (!Object.hasOwn(modelDefinitions, name)) throw new Error(`Unknown collection ${name}.`);
  for (const [name, model] of Object.entries(modelDefinitions)) {
    if (!Array.isArray(snapshot[name]))
      throw new Error(`Snapshot must include ${name} as an array.`);
    const seen = new Set();
    result[name] = snapshot[name].map((source) => {
      if (
        !source ||
        typeof source.id !== 'string' ||
        !source.id ||
        seen.has(source.id)
      )
        throw new Error(`Missing or duplicate ID in ${name}.`);
      seen.add(source.id);
      for (const field of Object.keys(source))
        if (
          !['id', 'createdAt', 'updatedAt'].includes(field) &&
          !Object.hasOwn(model.fields, field)
        )
          throw new Error(`Unknown field ${name}.${field}.`);
      const row = { ...model.defaults, ...source };
      for (const field of dateFields[name]) {
        if (row[field] == null) continue;
        let value = row[field];
        if (typeof value === 'string') {
          if (
            ['startTime', 'endTime'].includes(field) &&
            /^\d{2}:\d{2}/.test(value)
          )
            value = `1970-01-01T${value}Z`;
          else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) value += 'T00:00:00Z';
          else if (!/(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value)) value += 'Z';
        }
        row[field] = new Date(value);
        if (!Number.isFinite(row[field].getTime()))
          throw new Error(`Invalid date ${name}.${field}.`);
      }
      return row;
    });
  }
  for (const [name, model] of Object.entries(modelDefinitions)) {
    for (const [field, target] of Object.entries(model.references ?? {})) {
      const ids = new Set(result[target].map((row) => row.id));
      for (const row of result[name])
        if (row[field] != null && !ids.has(row[field]))
          throw new Error(`Broken reference ${name}.${field} on ${row.id}.`);
    }
  }
  return result;
}

export async function importSnapshot(db, snapshot, apply = false) {
  const normalized = normalizeSnapshot(snapshot);
  const dryRun = new Error('DRY_RUN_ROLLBACK');
  const counts = Object.fromEntries(
    Object.entries(normalized).map(([name, rows]) => [name, rows.length]),
  );
  try {
    await db.transaction(async (tx) => {
      // Refuse to merge, overwrite or delete existing records.
      for (const name of Object.keys(modelDefinitions)) {
        if (await tx.repository(name).count())
          throw new Error(
            `Target collection ${name} is not empty. Use a fresh database.`,
          );
      }
      for (const name of Object.keys(modelDefinitions)) {
        if (!normalized[name].length) continue;
        // Raw inserts allow references to later collections; all references were
        // checked above. Server validators/indexes validate the entire snapshot.
        await tx.database.collection(name).insertMany(
          normalized[name].map(({ id, ...row }) => ({ _id: id, ...row })),
          { session: tx.session },
        );
      }
      for (const [name, count] of Object.entries(counts)) {
        if ((await tx.repository(name).count()) !== count)
          throw new Error(`Count mismatch for ${name}.`);
      }
      if (!apply) throw dryRun;
    });
  } catch (error) {
    if (error !== dryRun) throw error;
  }
  return counts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = process.argv[2];
  if (!file || process.argv.slice(3).some((arg) => arg !== '--apply'))
    throw new Error(
      'Usage: npm run db:import -- exports/source.json [--apply]',
    );
  const snapshot = JSON.parse(await readFile(file, 'utf8'));
  const db = new DatabaseService();
  try {
    await db.onModuleInit();
    const apply = process.argv.includes('--apply');
    console.log(await importSnapshot(db, snapshot, apply));
    console.log(
      apply
        ? 'Import committed. IDs and relationships preserved.'
        : 'Dry run passed. All document writes rolled back; use --apply to commit.',
    );
  } finally {
    await db.onModuleDestroy();
  }
}
