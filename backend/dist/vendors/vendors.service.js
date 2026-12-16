var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { VerificationStatus } from '../database/models.js';
import { publicVendorFields } from './public-profile.js';
let VendorsService = class VendorsService {
    db;
    constructor(db) {
        this.db = db;
    }
    async search(filters) {
        const aliases = {
            mundan: ['Mundan', 'मुंडन'], pind_daan: ['Pind', 'पिंड'], satyanarayan_puja: ['Satyanarayan', 'सत्यनारायण'],
            ganga_aarti: ['Ganga', 'गंगा'], vivah_puja: ['Vivah', 'Wedding', 'विवाह'], namkaran: ['Namkaran', 'नामकरण'],
            griha_pravesh: ['Griha', 'गृह'], shraddh: ['Shraddh', 'श्राद्ध'], rudrabhishek: ['Rudrabhishek', 'रुद्राभिषेक'], navgraha_puja: ['Navgraha', 'नवग्रह'],
        };
        const listingFilters = {
            status: 'ACTIVE',
            ...(filters.category && { $or: [{ category: filters.category }, ...(aliases[filters.category] || []).map(title => ({ title: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }))] }),
            ...((filters.minPrice !== undefined || filters.maxPrice !== undefined) && { price: { ...(filters.minPrice !== undefined && { $gte: filters.minPrice }), ...(filters.maxPrice !== undefined && { $lte: filters.maxPrice }) } }),
        };
        if ([filters.minPrice, filters.maxPrice, filters.minRating].some(n => n !== undefined && (!Number.isFinite(n) || n < 0)))
            throw new BadRequestException('Invalid search filters.');
        const matchingListings = (filters.category || filters.minPrice !== undefined || filters.maxPrice !== undefined)
            ? await this.db.listing.find({ filter: listingFilters, fields: { vendorId: true } }) : null;
        const languageAliases = [
            ['Hindi', 'हिंदी', 'हिन्दी'], ['Bhojpuri', 'भोजपुरी'], ['Awadhi', 'अवधी'],
            ['English', 'अंग्रेजी', 'अंग्रेज़ी'], ['Sanskrit', 'संस्कृत'],
        ];
        const languages = filters.language && (languageAliases.find(group => group.some(value => value.toLocaleLowerCase() === filters.language.toLocaleLowerCase())) || [filters.language]);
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
    async findOne(id) {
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
        if (!vendor)
            throw new NotFoundException('पांडा जी नहीं मिले।');
        return vendor;
    }
    async getMyProfile(userId) {
        const vendor = await this.db.vendorProfile.findOne({
            filter: { userId },
            expand: { listings: true },
        });
        if (!vendor)
            throw new NotFoundException('प्रोफ़ाइल नहीं मिली।');
        return vendor;
    }
    async getAvailability(vendorId, date) {
        return this.db.availabilitySlot.find({
            filter: {
                vendorId,
                isBooked: false,
                ...(date && { date: new Date(date) }),
            },
            sort: { date: 1, startTime: 1 },
        });
    }
    async setAvailability(userId, vendorId, slots) {
        const vendor = await this.db.vendorProfile.findOne({ filter: { userId } });
        if (!vendor)
            throw new ForbiddenException('विक्रेता प्रोफ़ाइल नहीं मिली।');
        if (vendor.id !== vendorId)
            throw new ForbiddenException('You can only set your own availability.');
        for (const slot of slots) {
            const date = new Date(`${slot.date}T00:00:00Z`);
            if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== slot.date || slot.endTime <= slot.startTime)
                throw new BadRequestException('Choose a valid date and an end time after the start time.');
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
};
VendorsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], VendorsService);
export { VendorsService };
//# sourceMappingURL=vendors.service.js.map