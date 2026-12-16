import { DatabaseService } from '../database/database.service.js';
export declare class UsersController {
    private db;
    constructor(db: DatabaseService);
    getUserBookings(id: string, req: any, view?: string): Promise<import("../database/models.js").Row[]>;
}
