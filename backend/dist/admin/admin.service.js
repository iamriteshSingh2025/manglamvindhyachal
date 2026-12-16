var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { VerificationStatus } from '../database/models.js';
let AdminService = class AdminService {
    db;
    constructor(db) {
        this.db = db;
    }
    async getPendingVendors() {
        return this.db.vendorProfile.find({
            filter: { verificationStatus: VerificationStatus.PENDING },
            expand: { user: { fields: { id: true, name: true, phone: true } } },
            sort: { createdAt: 1 },
        });
    }
    async verifyVendor(vendorId, status, _comment) {
        if (!['VERIFIED', 'REJECTED'].includes(status))
            throw new BadRequestException('Choose VERIFIED or REJECTED.');
        return this.db.vendorProfile.update({
            filter: { id: vendorId },
            data: { verificationStatus: status },
        });
    }
    async getAnalytics() {
        const [totalUsers, totalVendors, totalBookings, totalRevenue, recentBookings] = await Promise.all([
            this.db.user.count({ filter: { role: 'USER' } }),
            this.db.vendorProfile.count({ filter: { verificationStatus: 'VERIFIED' } }),
            this.db.booking.count(),
            this.db.payment.aggregate([{ $group: { _id: null, amount: { $sum: '$amount' } } }]),
            this.db.booking.find({
                limit: 10,
                sort: { createdAt: -1 },
                expand: {
                    user: { fields: { name: true } },
                    listing: { fields: { title: true } },
                },
            }),
        ]);
        return {
            totalUsers,
            totalVendors,
            totalBookings,
            gmv: totalRevenue[0]?.amount || 0,
            recentBookings,
        };
    }
};
AdminService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], AdminService);
export { AdminService };
//# sourceMappingURL=admin.service.js.map