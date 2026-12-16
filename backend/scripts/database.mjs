import 'dotenv/config';
import { DatabaseService } from '../dist/database/database.service.js';

const db = new DatabaseService();
try {
  await db.onModuleInit();
  console.log(
    'MongoDB connection, replica set, collection validators and indexes verified.',
  );
} finally {
  await db.onModuleDestroy();
}
