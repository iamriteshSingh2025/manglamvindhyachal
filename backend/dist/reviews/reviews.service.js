var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException, NotFoundException, } from '@nestjs/common';
import { DatabaseService, isDuplicateKey, } from '../database/database.service.js';
import { BookingStatus } from '../database/models.js';
let ReviewsService = class ReviewsService {
    db;
    constructor(db) {
        this.db = db;
    }
    async create(userId, data) {
        try {
            return await this.db.transaction(async (tx) => {
                const booking = await tx.booking.findOne({
                    filter: { id: data.bookingId },
                });
                if (!booking)
                    throw new NotFoundException('बुकिंग नहीं मिली।');
                if (booking.userId !== userId)
                    throw new BadRequestException('आप इस बुकिंग की समीक्षा नहीं कर सकते।');
                if (booking.status !== BookingStatus.COMPLETED) {
                    throw new BadRequestException('सेवा पूर्ण होने के बाद ही समीक्षा दी जा सकती है।');
                }
                await tx.vendorProfile.update({
                    filter: { id: booking.vendorId },
                    data: {},
                    fields: { id: true },
                });
                const existingReview = await tx.review.findOne({
                    filter: { bookingId: data.bookingId },
                });
                if (existingReview)
                    throw new BadRequestException('इस बुकिंग की समीक्षा पहले से दे दी गई है।');
                if (!Number.isInteger(data.rating) ||
                    data.rating < 1 ||
                    data.rating > 5) {
                    throw new BadRequestException('रेटिंग 1 से 5 के बीच होनी चाहिए।');
                }
                const review = await tx.review.insert({
                    data: {
                        bookingId: data.bookingId,
                        userId,
                        vendorId: booking.vendorId,
                        rating: data.rating,
                        comment: data.comment,
                    },
                });
                const allReviews = await tx.review.find({
                    filter: { vendorId: booking.vendorId },
                    fields: { rating: true },
                });
                const avgRating = allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length;
                await tx.vendorProfile.update({
                    filter: { id: booking.vendorId },
                    data: { avgRating },
                });
                return review;
            });
        }
        catch (error) {
            if (isDuplicateKey(error))
                throw new BadRequestException('This booking has already been reviewed.');
            throw error;
        }
    }
};
ReviewsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], ReviewsService);
export { ReviewsService };
//# sourceMappingURL=reviews.service.js.map