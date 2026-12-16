import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  DatabaseService,
  isDuplicateKey,
} from '../database/database.service.js';
import { BookingStatus } from '../database/models.js';

@Injectable()
export class ReviewsService {
  constructor(private db: DatabaseService) {}

  async create(
    userId: string,
    data: {
      bookingId: string;
      rating: number;
      comment?: string;
    },
  ) {
    try {
      return await this.db.transaction(async (tx) => {
        // Only allow review after booking is COMPLETED
        const booking = await tx.booking.findOne({
          filter: { id: data.bookingId },
        });
        if (!booking) throw new NotFoundException('बुकिंग नहीं मिली।');
        if (booking.userId !== userId)
          throw new BadRequestException(
            'आप इस बुकिंग की समीक्षा नहीं कर सकते।',
          );
        if (booking.status !== BookingStatus.COMPLETED) {
          throw new BadRequestException(
            'सेवा पूर्ण होने के बाद ही समीक्षा दी जा सकती है।',
          );
        }

        // Serialize rating recalculation for simultaneous reviews of this vendor.
        await tx.vendorProfile.update({
          filter: { id: booking.vendorId },
          data: {},
          fields: { id: true },
        });
        const existingReview = await tx.review.findOne({
          filter: { bookingId: data.bookingId },
        });
        if (existingReview)
          throw new BadRequestException(
            'इस बुकिंग की समीक्षा पहले से दे दी गई है।',
          );

        if (
          !Number.isInteger(data.rating) ||
          data.rating < 1 ||
          data.rating > 5
        ) {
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

        // Update vendor's average rating
        const allReviews = await tx.review.find({
          filter: { vendorId: booking.vendorId },
          fields: { rating: true },
        });
        const avgRating =
          allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length;
        await tx.vendorProfile.update({
          filter: { id: booking.vendorId },
          data: { avgRating },
        });

        return review;
      });
    } catch (error) {
      if (isDuplicateKey(error))
        throw new BadRequestException(
          'This booking has already been reviewed.',
        );
      throw error;
    }
  }
}
