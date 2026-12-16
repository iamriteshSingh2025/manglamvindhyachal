import { DatabaseService } from '../database/database.service.js';
import type { CreatePandaDto } from './panda.dto.js';
export declare class PandasService {
    private db;
    constructor(db: DatabaseService);
    create(userId: string, data: CreatePandaDto, allowUpdate?: boolean): Promise<import("../database/models.js").Row>;
    findAll(): Promise<import("../database/models.js").Row[]>;
    findOne(id: string): Promise<import("../database/models.js").Row>;
}
