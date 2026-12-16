import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { VerificationStatus } from '../database/models.js';
import { publicVendorFields } from './public-profile.js';

@Injectable()
export class VendorsService {
  constructor(private db: DatabaseService) {}

  async search(filters: {
    category?: string;
    language?: string;
    minPrice?: number;
    maxPrice?: number;
    minRating?: number;
    date?: string;
  }) {
    const aliases: Record<string, string[]> = {
      mundan: ['Mundan', 'मुंडन'], pind_daan: ['Pind', 'पिंड'], satyanarayan_puja: ['Satyanarayan', 'सत्यनारायण'],
      ganga_aarti: ['Ganga', 'गंगा'], vivah_puja: ['Vivah', 'Wedding', 'विवाह'], namkaran: ['Namkaran', 'नामकरण'],
      griha_pravesh: ['Griha', 'गृह'], shraddh: ['Shraddh', 'श्राद्ध'], rudrabhishek: ['Rudrabhishek', 'रुद्राभिषेक'], navgraha_puja: ['Navgraha', 'नवग्रह'],
    };
    const listingFilters = {
      status: 'ACTIVE' as const,
      ...(filters.category && { $or: [{ category: filters.category }, ...(aliases[filters.category] || []).map(title => ({ title: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }))] }),
      ...((filters.minPrice !== undefined || filters.maxPrice !== undefined) && { price: { ...(filters.minPrice !== undefined && { $gte: filters.minPrice }), ...(filters.maxPrice !== undefined && { $lte: filters.maxPrice }) } }),
    };
    if ([filters.minPrice, filters.maxPrice, filters.minRating].some(n => n !== undefined && (!Number.isFinite(n) || n < 0))) throw new BadRequestException('Invalid search filters.');
    const matchingListings = (filters.category || filters.minPrice !== undefined || filters.maxPrice !== undefined)
      ? await this.db.listing.find({ filter: listingFilters, fields: { vendorId: true } }) : null;
    const languageAliases = [
      ['Hindi', 'हिंदी', 'हिन्दी'], ['Bhojpuri', 'भोजपुरी'], ['Awadhi', 'अवधी'],
      ['English', 'अंग्रेजी', 'अंग्रेज़ी'], ['Sanskrit', 'संस्कृत'],
    ];
    const languages = filters.language && (languageAliases.find(group => group.some(value => value.toLocaleLowerCase() === filters.language!.toLocaleLowerCase())) || [filters.language]);
    const vendors = await this.db.vendorProfile.find({
      filter: {
        verificationStatus: VerificationStatus.VERIFIED,
        ...(matchingListings && { id: { $in: [...new Set(matchingListings.map(listing => listing.vendorId))] } }),
        ...(filters.language && {
          languages: { $in: languages },
        }),
        ...(filters.minRating && {
          avgRating: { $gte: filters.minRating },
        }),
      },
      fields: {
        ...publicVendorFields,
        listings: {
          filter: listingFilters,
          limit: 3,
        },
      },
      sort: { avgRating: -1 },
    });
    return vendors;
  }

  async findOne(id: string) {
    const vendor = await this.db.vendorProfile.findOne({
      filter: { id },
      fields: {
        ...publicVendorFields,
        listings: { filter: { status: 'ACTIVE' } },
        reviews: {
          expand: { user: { fields: { id: true, name: true } } },
          sort: { createdAt: -1 },
          limit: 20,
        },
      },
    });
    if (!vendor) throw new NotFoundException('पांडा जी नहीं मिले।');
    return vendor;
  }

  async getMyProfile(userId: string) {
    const vendor = await this.db.vendorProfile.findOne({
      filter: { userId },
      expand: { listings: true },
    });
    if (!vendor) throw new NotFoundException('प्रोफ़ाइल नहीं मिली।');
    return vendor;
  }

  async getAvailability(vendorId: string, date?: string) {
    return this.db.availabilitySlot.find({
      filter: {
        vendorId,
        isBooked: false,
        ...(date && { date: new Date(date) }),
      },
      sort: { date: 1, startTime: 1 },
    });
  }

  async setAvailability(
    userId: string,
    vendorId: string,
    slots: { date: string; startTime: string; endTime: string }[],
  ) {
    const vendor = await this.db.vendorProfile.findOne({ filter: { userId } });
    if (!vendor) throw new ForbiddenException('विक्रेता प्रोफ़ाइल नहीं मिली।');

    if (vendor.id !== vendorId) throw new ForbiddenException('You can only set your own availability.');
    for (const slot of slots) {
      const date = new Date(`${slot.date}T00:00:00Z`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== slot.date || slot.endTime <= slot.startTime) throw new BadRequestException('Choose a valid date and an end time after the start time.');
    }
    return this.db.availabilitySlot.insertMany({
      data: slots.map((s) => ({
        vendorId: vendor.id,
        date: new Date(s.date),
        startTime: new Date(`1970-01-01T${s.startTime}:00Z`),
        endTime: new Date(`1970-01-01T${s.endTime}:00Z`),
      })),
    });
  }
}
