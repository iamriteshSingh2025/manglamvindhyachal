import { AdminService } from './admin.service.js';
import { VerificationStatus } from '../database/models.js';
export declare class AdminController {
    private adminService;
    constructor(adminService: AdminService);
    getPendingVendors(): Promise<import("../database/models.js").Row[]>;
    verifyVendor(id: string, status: VerificationStatus, comment?: string): Promise<import("../database/models.js").Row>;
    getAnalytics(): Promise<{
        totalUsers: number;
        totalVendors: number;
        totalBookings: number;
        gmv: any;
        recentBookings: import("../database/models.js").Row[];
    }>;
}
