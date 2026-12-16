import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { publicVendorFields } from '../vendors/public-profile.js';

@Injectable()
export class ListingsService {
  constructor(private db: DatabaseService) {}

  async create(userId: string, data: {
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
  }) {
    const vendor = await this.db.vendorProfile.findOne({ filter: { userId } });
    if (!vendor) throw new ForbiddenException('केवल सत्यापित पांडा जी लिस्टिंग बना सकते हैं।');

    return this.db.listing.insert({
      data: { vendorId: vendor.id, ...data },
    });
  }

  async findOne(id: string) {
    const listing = await this.db.listing.findOne({
      filter: { id },
      expand: { vendor: { fields: publicVendorFields } },
    });
    if (!listing) throw new NotFoundException('लिस्टिंग नहीं मिली।');
    return listing;
  }

  async update(id: string, userId: string, data: Partial<{
    title: string;
    description: string;
    price: number;
    status: 'ACTIVE' | 'PAUSED';
    includesSamagri: boolean;
    maxGroupSize: number;
  }>) {
    const listing = await this.db.listing.findOne({
      filter: { id },
      expand: { vendor: true },
    });
    if (!listing) throw new NotFoundException('लिस्टिंग नहीं मिली।');
    if (listing.vendor.userId !== userId) throw new ForbiddenException('आप इसे संपादित नहीं कर सकते।');

    return this.db.listing.update({ filter: { id }, data });
  }

  async findByVendor(vendorId: string) {
    return this.db.listing.find({ filter: { vendorId } });
  }
}
