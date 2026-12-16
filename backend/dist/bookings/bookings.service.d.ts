import { DatabaseService } from '../database/database.service.js';
import { BookingStatus } from '../database/models.js';
import type { CreateBookingDto } from './booking.dto.js';
export declare class BookingsService {
    private db;
    constructor(db: DatabaseService);
    create(userId: string, data: CreateBookingDto): Promise<import("../database/models.js").Row>;
    updateStatus(bookingId: string, actorUserId: string, actorRole: string, status: BookingStatus): Promise<import("../database/models.js").Row | null>;
    findOne(id: string, userId: string, role: string): Promise<import("../database/models.js").Row>;
    cancel(bookingId: string, userId: string): Promise<import("../database/models.js").Row | null>;
}
