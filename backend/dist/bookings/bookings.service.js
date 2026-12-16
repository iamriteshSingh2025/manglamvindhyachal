var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common';
import { DatabaseService, isDuplicateKey } from '../database/database.service.js';
const bookingExpand = {
    listing: true,
    user: { fields: { id: true, name: true, phone: true } },
    vendor: { fields: { id: true, userId: true, photoUrl: true, user: { fields: { name: true, phone: true } } } },
    review: true,
};
let BookingsService = class BookingsService {
    db;
    constructor(db) {
        this.db = db;
    }
    async create(userId, data) {
        const scheduledDate = new Date(data.scheduledDate);
        if (!Number.isFinite(scheduledDate.getTime()) || scheduledDate <= new Date())
            throw new BadRequestException('Choose a valid date and time in the future.');
        if (scheduledDate.getUTCSeconds() !== 0 || scheduledDate.getUTCMilliseconds() !== 0)
            throw new BadRequestException('Bookings must start on a whole minute.');
        const calendarDate = new Date(`${data.scheduledDate.slice(0, 10)}T00:00:00Z`);
        if (calendarDate.toISOString().slice(0, 10) !== data.scheduledDate.slice(0, 10))
            throw new BadRequestException('Choose a valid calendar date.');
        try {
            return await this.db.transaction(async (tx) => {
                const listing = await tx.listing.findOne({ filter: { id: data.listingId }, expand: { vendor: true } });
                if (!listing)
                    throw new NotFoundException('Pooja service not found.');
                if (listing.vendorId !== data.vendorId)
                    throw new BadRequestException('The selected Pooja does not belong to this Panda.');
                if (listing.status !== 'ACTIVE' || listing.vendor.verificationStatus === 'REJECTED')
                    throw new BadRequestException('This Pooja is unavailable.');
                if (listing.vendor.userId === userId)
                    throw new BadRequestException('You cannot book yourself.');
                if (!Number.isInteger(data.groupSize) || data.groupSize < 1 || (listing.maxGroupSize && data.groupSize > listing.maxGroupSize))
                    throw new BadRequestException('Invalid group size for this Pooja.');
                if (data.slotId) {
                    const slot = await tx.availabilitySlot.findOne({ filter: { id: data.slotId } });
                    if (!slot || slot.vendorId !== data.vendorId || slot.isBooked)
                        throw new ConflictException('This Panda slot is unavailable.');
                    const local = new Date(scheduledDate.getTime() + 330 * 60000);
                    if (slot.date.toISOString().slice(0, 10) !== local.toISOString().slice(0, 10) || slot.startTime.toISOString().slice(11, 16) !== local.toISOString().slice(11, 16))
                        throw new BadRequestException('The selected date and time do not match this slot.');
                    const claimed = await tx.availabilitySlot.updateMany({ filter: { id: slot.id, isBooked: false }, data: { isBooked: true } });
                    if (!claimed.count)
                        throw new ConflictException('This Panda slot is unavailable.');
                }
                const conflict = await tx.booking.findOne({ filter: { vendorId: data.vendorId, scheduledDate, status: { $ne: 'CANCELLED' } } });
                if (conflict)
                    throw new ConflictException('This Panda is already booked at this date and time. Choose another time.');
                return tx.booking.insert({ data: {
                        userId, vendorId: listing.vendorId, listingId: listing.id, slotId: data.slotId,
                        scheduledDate, groupSize: data.groupSize, performedOnBehalfOf: data.performedOnBehalfOf,
                        customerName: data.customerName.trim(), customerPhone: data.customerPhone,
                        location: data.location.trim(), notes: data.notes?.trim(), priceAgreed: listing.price,
                    }, expand: bookingExpand });
            });
        }
        catch (error) {
            if (isDuplicateKey(error))
                throw new ConflictException('This Panda is already booked at this date and time. Choose another time.');
            throw error;
        }
    }
    async updateStatus(bookingId, actorUserId, actorRole, status) {
        return this.db.transaction(async (tx) => {
            const booking = await tx.booking.findOne({ filter: { id: bookingId }, expand: { vendor: true } });
            if (!booking)
                throw new NotFoundException('Booking not found.');
            if (booking.vendor.userId !== actorUserId && actorRole !== 'ADMIN')
                throw new ForbiddenException('You can only manage your own Panda bookings.');
            const transitions = { PENDING: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['COMPLETED', 'CANCELLED', 'DISPUTED'], DISPUTED: ['COMPLETED', 'CANCELLED'], COMPLETED: [], CANCELLED: [] };
            if (!transitions[booking.status]?.includes(status))
                throw new BadRequestException('Invalid booking status transition.');
            if (status === 'COMPLETED' && booking.scheduledDate > new Date())
                throw new BadRequestException('A future Pooja cannot be marked completed.');
            const result = await tx.booking.updateMany({ filter: { id: bookingId, status: booking.status }, data: { status, ...(status === 'CANCELLED' && { slotId: null }) } });
            if (!result.count)
                throw new ConflictException('Booking changed. Refresh and try again.');
            if (status === 'CANCELLED' && booking.slotId)
                await tx.availabilitySlot.update({ filter: { id: booking.slotId }, data: { isBooked: false } });
            return tx.booking.findOne({ filter: { id: bookingId }, expand: bookingExpand });
        });
    }
    async findOne(id, userId, role) {
        const booking = await this.db.booking.findOne({ filter: { id }, expand: { ...bookingExpand, payment: true } });
        if (!booking)
            throw new NotFoundException('Booking not found.');
        if (booking.userId !== userId && booking.vendor.userId !== userId && role !== 'ADMIN')
            throw new ForbiddenException('You cannot view this booking.');
        return booking;
    }
    async cancel(bookingId, userId) {
        return this.db.transaction(async (tx) => {
            const booking = await tx.booking.findOne({ filter: { id: bookingId } });
            if (!booking)
                throw new NotFoundException('Booking not found.');
            if (booking.userId !== userId)
                throw new ForbiddenException('You can only cancel your own bookings.');
            if (booking.status === 'CANCELLED')
                return booking;
            if (!['PENDING', 'CONFIRMED'].includes(booking.status))
                throw new BadRequestException('This booking cannot be cancelled.');
            const result = await tx.booking.updateMany({ filter: { id: bookingId, status: booking.status }, data: { status: 'CANCELLED', slotId: null } });
            if (!result.count)
                throw new ConflictException('Booking changed. Refresh and try again.');
            if (booking.slotId)
                await tx.availabilitySlot.update({ filter: { id: booking.slotId }, data: { isBooked: false } });
            return tx.booking.findOne({ filter: { id: bookingId } });
        });
    }
};
BookingsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], BookingsService);
export { BookingsService };
//# sourceMappingURL=bookings.service.js.map