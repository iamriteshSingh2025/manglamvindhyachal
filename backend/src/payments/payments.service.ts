import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ServiceUnavailableException, ConflictException } from '@nestjs/common';
import { DatabaseService, isDuplicateKey } from '../database/database.service.js';
import { BookingStatus } from '../database/models.js';

@Injectable()
export class PaymentsService {
  constructor(private db: DatabaseService) {}

  // Creates a payment record after Razorpay order creation
  // In production, call Razorpay API here and return order_id
  async createOrder(userId: string, bookingId: string) {
    if (process.env.NODE_ENV === 'production') throw new ServiceUnavailableException('Live payment processing is not configured.');
    const booking = await this.db.booking.findOne({
      filter: { id: bookingId },
      expand: { payment: true, listing: true },
    });
    if (!booking) throw new NotFoundException('बुकिंग नहीं मिली।');
    if (booking.userId !== userId) throw new ForbiddenException('अनुमति नहीं है।');
    if (booking.status !== 'CONFIRMED') throw new BadRequestException('The Panda must confirm this booking before payment.');
    if (booking.listing.priceType === 'QUOTE_ONLY') throw new BadRequestException('Agree on a price with the Panda before payment.');
    if (booking.payment) return booking.payment;

    // Read after ConfigModule has loaded .env, rather than at module import time.
    const commissionRate = Number(process.env.COMMISSION_RATE || 0.15);
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 1) {
      throw new ServiceUnavailableException('COMMISSION_RATE must be a number between 0 and 1.');
    }
    const commissionAmount = booking.priceAgreed * commissionRate;
    const vendorPayoutAmount = booking.priceAgreed - commissionAmount;

    // Demo: create payment in CAPTURED state directly
    try {
      return await this.db.transaction(async tx => {
        // Lock and recheck the booking so cancellation cannot race payment.
        const locked = await tx.booking.updateMany({ filter: { id: bookingId, status: 'CONFIRMED' }, data: { status: 'CONFIRMED' } });
        if (!locked.count) throw new ConflictException('Booking changed. Refresh and try again.');
        const existing = await tx.payment.findOne({ filter: { bookingId } });
        if (existing) return existing;
        return tx.payment.insert({
          data: { bookingId, amount: booking.priceAgreed, commissionAmount, vendorPayoutAmount, status: 'CAPTURED', gatewayTxnId: `DEMO_${Date.now()}` },
        });
      });
    } catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException('A payment already exists for this booking.');
      throw error;
    }
  }

  // Webhook handler — in production: verify Razorpay signature
  async handleWebhook(_payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) {
    // TODO: verify signature with Razorpay secret
    throw new ServiceUnavailableException('Payment gateway webhook verification is not configured.');
  }

  async releaseVendorPayout(bookingId: string) {
    const booking = await this.db.booking.findOne({
      filter: { id: bookingId },
      expand: { payment: true },
    });
    if (!booking || !booking.payment) throw new NotFoundException('भुगतान नहीं मिला।');
    if (booking.status !== BookingStatus.COMPLETED) {
      throw new ForbiddenException('सेवा पूर्ण होने के बाद ही भुगतान जारी होगा।');
    }

    return this.db.payment.update({
      filter: { bookingId },
      data: { status: 'PAYOUT_RELEASED' },
    });
  }
}
