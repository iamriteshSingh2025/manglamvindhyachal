import {
  Controller,
  Get,
  Param,
  Query,
  Request,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { DatabaseService } from '../database/database.service.js';

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private db: DatabaseService) {}

  @Get(':id/bookings')
  async getUserBookings(
    @Param('id') id: string,
    @Request() req: any,
    @Query('as') view?: string,
  ) {
    if (req.user.userId !== id && req.user.role !== 'ADMIN') {
      throw new ForbiddenException('You can only view your own bookings');
    }

    if (view === 'panda') {
      const vendor = await this.db.vendorProfile.findOne({
        filter: { userId: id },
        fields: { id: true },
      });
      if (!vendor) return [];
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
}
