import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import {
  MongoClient,
  MongoServerError,
  type Db,
  type Document,
  type ClientSession,
} from 'mongodb';
import { randomUUID } from 'node:crypto';
import {
  modelDefinitions,
  validatorFor,
  type ModelName,
  type Row,
} from './models.js';

export interface Selection {
  [field: string]: boolean | Query;
}
export interface Query {
  filter?: Document;
  fields?: Selection;
  expand?: Selection;
  sort?: Record<string, 1 | -1>;
  limit?: number;
}

// Only API-level `id` needs mapping. All predicates use native MongoDB operators.
function mongoFilter(value: any): any {
  if (Array.isArray(value)) return value.map(mongoFilter);
  if (
    !value ||
    typeof value !== 'object' ||
    value instanceof Date ||
    value instanceof RegExp
  )
    return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key === 'id' ? '_id' : key,
      mongoFilter(item),
    ]),
  );
}
const defined = (data: Document) =>
  Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
export const isDuplicateKey = (error: unknown) =>
  error instanceof MongoServerError && error.code === 11000;

export class Repository {
  constructor(
    private store: DatabaseContext,
    readonly name: ModelName,
  ) {}
  private get collection() {
    return this.store.database.collection<Document & { _id: string }>(
      this.name,
    );
  }
  private get options() {
    return { session: this.store.session };
  }

  async find(query: Query = {}): Promise<Row[]> {
    const model = modelDefinitions[this.name];
    let projection: Document | undefined;
    if (query.fields) {
      projection = { _id: 1 };
      for (const [field, selection] of Object.entries(query.fields)) {
        if (!selection) continue;
        const relation = model.relations[field];
        if (relation)
          projection[relation.local === 'id' ? '_id' : relation.local] = 1;
        else projection[field === 'id' ? '_id' : field] = 1;
      }
    }
    let cursor = this.collection.find(mongoFilter(query.filter ?? {}), {
      ...this.options,
      ...(projection && { projection }),
    });
    if (query.sort) cursor = cursor.sort(mongoFilter(query.sort));
    if (query.limit) cursor = cursor.limit(query.limit);
    const records = await cursor.toArray();
    const result: Row[] = [];
    // Driver sessions must not run parallel operations inside a transaction.
    for (const record of records) {
      const { _id, _version, ...data } = record;
      const row: Row = { id: _id, ...data };
      for (const [field, selection] of Object.entries(
        query.fields ?? query.expand ?? {},
      )) {
        const relation = model.relations[field];
        if (!selection || !relation) continue;
        const nested = typeof selection === 'object' ? selection : {};
        const localValue = row[relation.local];
        row[field] =
          localValue == null
            ? relation.many
              ? []
              : null
            : relation.many
              ? await this.store
                  .repository(relation.model)
                  .find({
                    ...nested,
                    filter: {
                      ...nested.filter,
                      [relation.foreign]: localValue,
                    },
                  })
              : await this.store
                  .repository(relation.model)
                  .findOne({
                    ...nested,
                    filter: {
                      ...nested.filter,
                      [relation.foreign]: localValue,
                    },
                  });
      }
      result.push(
        query.fields
          ? (Object.fromEntries(
              Object.keys(query.fields)
                .filter((key) => query.fields![key])
                .map((key) => [key, row[key]]),
            ) as Row)
          : row,
      );
    }
    return result;
  }

  async findOne(query: Query): Promise<Row | null> {
    return (await this.find({ ...query, limit: 1 }))[0] ?? null;
  }
  async count(query: Query = {}) {
    return this.collection.countDocuments(
      mongoFilter(query.filter ?? {}),
      this.options,
    );
  }
  async aggregate(pipeline: Document[]) {
    return this.collection.aggregate(pipeline, this.options).toArray();
  }

  private async validateReferences(data: Document) {
    for (const [field, target] of Object.entries(
      modelDefinitions[this.name].references ?? {},
    )) {
      if (data[field] != null) {
        // Lock the parent in the same transaction as the child write. A racing
        // parent deletion must retry and see the new reference (or vice versa).
        const parent = await this.store.database
          .collection<Document & { _id: string }>(target)
          .findOneAndUpdate(
            { _id: data[field] },
            { $inc: { _version: 1 } },
            {
              ...this.options,
              projection: { _id: 1 },
              returnDocument: 'after',
            },
          );
        if (!parent)
          throw new BadRequestException(`Referenced ${target} does not exist.`);
      }
    }
  }

  async insert(query: Query & { data: Document }): Promise<Row> {
    if (
      !this.store.session &&
      Object.keys(modelDefinitions[this.name].references ?? {}).length
    )
      return this.store.transaction((tx) =>
        tx.repository(this.name).insert(query),
      );
    await this.validateReferences(query.data);
    const model = modelDefinitions[this.name];
    const now = new Date();
    const { id = randomUUID(), ...data } = defined(query.data);
    await this.collection.insertOne(
      {
        _id: id,
        ...model.defaults,
        createdAt: now,
        ...(model.updated && { updatedAt: now }),
        ...data,
      },
      this.options,
    );
    return (await this.findOne({ ...query, filter: { id } }))!;
  }

  async insertMany(query: { data: Document[] }): Promise<{ count: number }> {
    if (!this.store.session)
      return this.store.transaction((tx) =>
        tx.repository(this.name).insertMany(query),
      );
    if (!query.data.length) return { count: 0 };
    for (const row of query.data) await this.validateReferences(row);
    const model = modelDefinitions[this.name];
    const now = new Date();
    const documents = query.data.map((row) => {
      const { id = randomUUID(), ...data } = defined(row);
      return {
        _id: id,
        ...model.defaults,
        createdAt: now,
        ...(model.updated && { updatedAt: now }),
        ...data,
      };
    });
    const result = await this.collection.insertMany(documents, this.options);
    return { count: result.insertedCount };
  }

  async update(query: Query & { data: Document }): Promise<Row> {
    if (
      !this.store.session &&
      Object.keys(modelDefinitions[this.name].references ?? {}).some(
        (field) => query.data[field] != null,
      )
    )
      return this.store.transaction((tx) =>
        tx.repository(this.name).update(query),
      );
    await this.validateReferences(query.data);
    const record = await this.collection.findOneAndUpdate(
      mongoFilter(query.filter ?? {}),
      {
        $set: {
          ...defined(query.data),
          ...(modelDefinitions[this.name].updated && { updatedAt: new Date() }),
        },
        // A real write is required even when business fields have not changed:
        // payment/cancellation transactions synchronize on the booking document.
        $inc: { _version: 1 },
      },
      { ...this.options, returnDocument: 'after' },
    );
    if (!record) throw new NotFoundException(`${this.name} not found.`);
    return (await this.findOne({ ...query, filter: { id: record._id } }))!;
  }

  async updateMany(query: {
    filter: Document;
    data: Document;
  }): Promise<{ count: number }> {
    if (!this.store.session)
      return this.store.transaction((tx) =>
        tx.repository(this.name).updateMany(query),
      );
    await this.validateReferences(query.data);
    const result = await this.collection.updateMany(
      mongoFilter(query.filter),
      {
        $set: {
          ...defined(query.data),
          ...(modelDefinitions[this.name].updated && { updatedAt: new Date() }),
        },
        $inc: { _version: 1 },
      },
      this.options,
    );
    return { count: result.matchedCount };
  }

  async deleteMany(query: Query): Promise<{ count: number }> {
    if (!this.store.session)
      return this.store.transaction((tx) =>
        tx.repository(this.name).deleteMany(query),
      );
    const records = await this.find({
      filter: query.filter,
      fields: { id: true },
    });
    for (const record of records)
      await this.delete({ filter: { id: record.id } });
    return { count: records.length };
  }

  async delete(query: Query): Promise<Row> {
    if (!this.store.session)
      return this.store.transaction((tx) =>
        tx.repository(this.name).delete(query),
      );
    const record = await this.findOne(query);
    if (!record) throw new NotFoundException(`${this.name} not found.`);
    // Preserve the previous foreign-key restrictions and cascading ownership.
    for (const [childName, model] of Object.entries(modelDefinitions)) {
      for (const [field, target] of Object.entries(model.references ?? {})) {
        if (target !== this.name) continue;
        const child = this.store.repository(childName as ModelName);
        const children = await child.count({ filter: { [field]: record.id } });
        if (!children) continue;
        if (
          Array.isArray(model.fields[field]?.bsonType) &&
          model.fields[field].bsonType.includes('null')
        ) {
          await child.updateMany({
            filter: { [field]: record.id },
            data: { [field]: null },
          });
          continue;
        }
        const cascade =
          (this.name === 'user' && childName === 'vendorProfile') ||
          (this.name === 'vendorProfile' &&
            ['listing', 'availabilitySlot'].includes(childName));
        if (!cascade)
          throw new ConflictException(
            `${this.name} is still referenced by ${childName}.`,
          );
        await child.deleteMany({ filter: { [field]: record.id } });
      }
    }
    await this.collection.deleteOne({ _id: record.id }, this.options);
    return record;
  }
}

export class DatabaseContext {
  constructor(
    readonly database: Db,
    readonly client: MongoClient,
    readonly session?: ClientSession,
  ) {}
  repository(name: ModelName) {
    return new Repository(this, name);
  }
  get user() {
    return this.repository('user');
  }
  get vendorProfile() {
    return this.repository('vendorProfile');
  }
  get listing() {
    return this.repository('listing');
  }
  get availabilitySlot() {
    return this.repository('availabilitySlot');
  }
  get booking() {
    return this.repository('booking');
  }
  get payment() {
    return this.repository('payment');
  }
  get review() {
    return this.repository('review');
  }
  get message() {
    return this.repository('message');
  }
  get panda() {
    return this.repository('panda');
  }
  async transaction<T>(
    action: (tx: DatabaseContext) => Promise<T>,
  ): Promise<T> {
    if (this.session) return action(this);
    const session = this.client.startSession();
    try {
      return await session.withTransaction(
        () => action(new DatabaseContext(this.database, this.client, session)),
        {
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
          readPreference: 'primary',
        },
      );
    } finally {
      await session.endSession();
    }
  }
}

@Injectable()
export class DatabaseService
  extends DatabaseContext
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const uri = process.env.MONGODB_URI;
    if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri))
      throw new Error(
        'MONGODB_URI is required. Configure a MongoDB replica set or Atlas URI in backend/.env.',
      );
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 15000,
      ignoreUndefined: true,
    });
    super(client.db(process.env.MONGODB_DB || undefined), client);
  }
  async onModuleInit() {
    try {
      await this.client.connect();
      const hello = await this.database.admin().command({ hello: 1 });
      if (!hello.setName && hello.msg !== 'isdbgrid')
        throw new Error(
          'MongoDB must run as a replica set or sharded cluster to support transactions.',
        );
      await this.ensureSchema();
    } catch (error) {
      await this.client.close();
      if (error instanceof Error && error.message.startsWith('MongoDB must'))
        throw error;
      throw new Error(
        'MongoDB initialization failed. Check MONGODB_URI, network access, schema permissions and existing data/index conflicts.',
        { cause: error },
      );
    }
  }
  async ensureSchema() {
    const existing = new Set(
      (
        await this.database.listCollections({}, { nameOnly: true }).toArray()
      ).map((c) => c.name),
    );
    for (const name of Object.keys(modelDefinitions) as ModelName[]) {
      const options = {
        validator: validatorFor(name),
        validationLevel: 'strict',
        validationAction: 'error',
      } as const;
      if (existing.has(name))
        await this.database.command({ collMod: name, ...options });
      else {
        try {
          await this.database.createCollection(name, options);
        } catch (error) {
          if (!(error instanceof MongoServerError && error.code === 48))
            throw error;
        }
      }
      await this.database
        .collection(name)
        .createIndexes(modelDefinitions[name].indexes);
    }
  }
  async onModuleDestroy() {
    await this.client.close();
  }
}
