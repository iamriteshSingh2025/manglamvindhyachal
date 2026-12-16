import { DatabaseService } from '../database/database.service.js';
export declare class ListingsService {
    private db;
    constructor(db: DatabaseService);
    create(userId: string, data: {
        type?: 'SERVICE' | 'PRODUCT';
        title: string;
        description: string;
        category: string;
        price: number;
        priceType?: 'FIXED' | 'STARTING_FROM' | 'QUOTE_ONLY';
        durationMinutes?: number;
        includesSamagri?: boolean;
        maxGroupSize?: number;
        photos?: string[];
    }): Promise<import("../database/models.js").Row>;
    findOne(id: string): Promise<import("../database/models.js").Row>;
    update(id: string, userId: string, data: Partial<{
        title: string;
        description: string;
        price: number;
        status: 'ACTIVE' | 'PAUSED';
        includesSamagri: boolean;
        maxGroupSize: number;
    }>): Promise<import("../database/models.js").Row>;
    findByVendor(vendorId: string): Promise<import("../database/models.js").Row[]>;
}
