import { BookingsService } from './bookings.service.js';
import { BookingStatus } from '../database/models.js';
import { CreateBookingDto } from './booking.dto.js';
export declare class BookingsController {
    private bookingsService;
    constructor(bookingsService: BookingsService);
    create(req: any, body: CreateBookingDto): Promise<import("../database/models.js").Row>;
    findOne(id: string, req: any): Promise<import("../database/models.js").Row>;
    updateStatus(id: string, req: any, status: BookingStatus): Promise<import("../database/models.js").Row | null>;
    cancel(id: string, req: any): Promise<import("../database/models.js").Row | null>;
}
