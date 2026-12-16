import { PaymentsService } from './payments.service.js';
export declare class PaymentsController {
    private paymentsService;
    constructor(paymentsService: PaymentsService);
    createOrder(req: any, bookingId: string): Promise<any>;
    handleWebhook(payload: any): Promise<void>;
}
