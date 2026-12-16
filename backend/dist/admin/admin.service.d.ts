import { DatabaseService } from '../database/database.service.js';
import { VerificationStatus } from '../database/models.js';
export declare class AdminService {
    private db;
    constructor(db: DatabaseService);
    getPendingVendors(): Promise<import("../database/models.js").Row[]>;
    verifyVendor(vendorId: string, status: VerificationStatus, _comment?: string): Promise<import("../database/models.js").Row>;
    getAnalytics(): Promise<{
        totalUsers: number;
        totalVendors: number;
        totalBookings: number;
        gmv: any;
        recentBookings: import("../database/models.js").Row[];
    }>;
}
