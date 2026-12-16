import { DatabaseService } from '../database/database.service.js';
export declare class PaymentsService {
    private db;
    constructor(db: DatabaseService);
    createOrder(userId: string, bookingId: string): Promise<any>;
    handleWebhook(_payload: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
    }): Promise<void>;
    releaseVendorPayout(bookingId: string): Promise<import("../database/models.js").Row>;
}
