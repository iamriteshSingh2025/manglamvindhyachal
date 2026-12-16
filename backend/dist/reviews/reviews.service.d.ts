import { DatabaseService } from '../database/database.service.js';
export declare class ReviewsService {
    private db;
    constructor(db: DatabaseService);
    create(userId: string, data: {
        bookingId: string;
        rating: number;
        comment?: string;
    }): Promise<import("../database/models.js").Row>;
}
