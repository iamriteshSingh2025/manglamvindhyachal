import { DatabaseService } from '../database/database.service.js';
export declare class VendorsService {
    private db;
    constructor(db: DatabaseService);
    search(filters: {
        category?: string;
        language?: string;
        minPrice?: number;
        maxPrice?: number;
        minRating?: number;
        date?: string;
    }): Promise<import("../database/models.js").Row[]>;
    findOne(id: string): Promise<import("../database/models.js").Row>;
    getMyProfile(userId: string): Promise<import("../database/models.js").Row>;
    getAvailability(vendorId: string, date?: string): Promise<import("../database/models.js").Row[]>;
    setAvailability(userId: string, vendorId: string, slots: {
        date: string;
        startTime: string;
        endTime: string;
    }[]): Promise<{
        count: number;
    }>;
}
