import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { MongoClient, type Db, type Document, type ClientSession } from 'mongodb';
import { type ModelName, type Row } from './models.js';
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
export declare const isDuplicateKey: (error: unknown) => boolean;
export declare class Repository {
    private store;
    readonly name: ModelName;
    constructor(store: DatabaseContext, name: ModelName);
    private get collection();
    private get options();
    find(query?: Query): Promise<Row[]>;
    findOne(query: Query): Promise<Row | null>;
    count(query?: Query): Promise<number>;
    aggregate(pipeline: Document[]): Promise<Document[]>;
    private validateReferences;
    insert(query: Query & {
        data: Document;
    }): Promise<Row>;
    insertMany(query: {
        data: Document[];
    }): Promise<{
        count: number;
    }>;
    update(query: Query & {
        data: Document;
    }): Promise<Row>;
    updateMany(query: {
        filter: Document;
        data: Document;
    }): Promise<{
        count: number;
    }>;
    deleteMany(query: Query): Promise<{
        count: number;
    }>;
    delete(query: Query): Promise<Row>;
}
export declare class DatabaseContext {
    readonly database: Db;
    readonly client: MongoClient;
    readonly session?: ClientSession | undefined;
    constructor(database: Db, client: MongoClient, session?: ClientSession | undefined);
    repository(name: ModelName): Repository;
    get user(): Repository;
    get vendorProfile(): Repository;
    get listing(): Repository;
    get availabilitySlot(): Repository;
    get booking(): Repository;
    get payment(): Repository;
    get review(): Repository;
    get message(): Repository;
    get panda(): Repository;
    transaction<T>(action: (tx: DatabaseContext) => Promise<T>): Promise<T>;
}
export declare class DatabaseService extends DatabaseContext implements OnModuleInit, OnModuleDestroy {
    constructor();
    onModuleInit(): Promise<void>;
    ensureSchema(): Promise<void>;
    onModuleDestroy(): Promise<void>;
}
