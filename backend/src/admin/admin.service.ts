import { Injectable, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { VerificationStatus } from '../database/models.js';

@Injectable()
export class AdminService {
  constructor(private db: DatabaseService) {}

  async getPendingVendors() {
    return this.db.vendorProfile.find({
      filter: { verificationStatus: VerificationStatus.PENDING },
      expand: { user: { fields: { id: true, name: true, phone: true } } },
      sort: { createdAt: 1 },
    });
  }

  async verifyVendor(vendorId: string, status: VerificationStatus, _comment?: string) {
    if (!['VERIFIED', 'REJECTED'].includes(status)) throw new BadRequestException('Choose VERIFIED or REJECTED.');
    return this.db.vendorProfile.update({
      filter: { id: vendorId },
      data: { verificationStatus: status },
    });
  }

  async getAnalytics() {
    const [totalUsers, totalVendors, totalBookings, totalRevenue, recentBookings] =
      await Promise.all([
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
}
