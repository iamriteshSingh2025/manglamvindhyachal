var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Get, Param, Query, Request, UseGuards, ForbiddenException, } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { DatabaseService } from '../database/database.service.js';
let UsersController = class UsersController {
    db;
    constructor(db) {
        this.db = db;
    }
    async getUserBookings(id, req, view) {
        if (req.user.userId !== id && req.user.role !== 'ADMIN') {
            throw new ForbiddenException('You can only view your own bookings');
        }
        if (view === 'panda') {
            const vendor = await this.db.vendorProfile.findOne({
                filter: { userId: id },
                fields: { id: true },
            });
            if (!vendor)
                return [];
            return this.db.booking.find({
                filter: { vendorId: vendor.id },
                expand: {
                    listing: true,
                    vendor: {
                        fields: {
                            id: true,
                            photoUrl: true,
                            user: { fields: { name: true, phone: true } },
                        },
                    },
                    user: true,
                },
                sort: { scheduledDate: 1 },
            });
        }
        return this.db.booking.find({
            filter: { userId: id },
            expand: {
                listing: true,
                vendor: {
                    fields: {
                        id: true,
                        photoUrl: true,
                        user: { fields: { name: true, phone: true } },
                    },
                },
                review: true,
                user: true,
            },
            sort: { createdAt: -1 },
        });
    }
};
__decorate([
    Get(':id/bookings'),
    __param(0, Param('id')),
    __param(1, Request()),
    __param(2, Query('as')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getUserBookings", null);
UsersController = __decorate([
    UseGuards(JwtAuthGuard),
    Controller('users'),
    __metadata("design:paramtypes", [DatabaseService])
], UsersController);
export { UsersController };
//# sourceMappingURL=users.controller.js.map