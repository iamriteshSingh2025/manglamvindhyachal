import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  DatabaseService,
  isDuplicateKey,
} from '../dist/database/database.service.js';
import { BookingsService } from '../dist/bookings/bookings.service.js';
import { ReviewsService } from '../dist/reviews/reviews.service.js';
import { VendorsService } from '../dist/vendors/vendors.service.js';
import { AdminService } from '../dist/admin/admin.service.js';
import { PaymentsService } from '../dist/payments/payments.service.js';
import { AuthService } from '../dist/auth/auth.service.js';
import { JwtService } from '@nestjs/jwt';
import { importSnapshot, normalizeSnapshot } from '../scripts/import-data.mjs';
import { modelDefinitions } from '../dist/database/models.js';

if (!process.env.TEST_MONGODB_URI || !process.env.TEST_MONGODB_DB)
  throw new Error(
    'Use npm run test:integration to provision an isolated replica set.',
  );
async function isolated(action) {
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.MONGODB_DB = `mangalam_test_${randomUUID().replaceAll('-', '')}`;
  const db = new DatabaseService();
  try {
    await db.onModuleInit();
    await action(db);
  } finally {
    await db.onModuleDestroy();
  }
}
async function fixtures(db) {
  const vendorUser = await db.user.insert({
    data: { phone: '9000000001', role: 'VENDOR', name: 'Panda' },
  });
  const customer = await db.user.insert({
    data: { phone: '9000000002', name: 'Customer' },
  });
  const vendor = await db.vendorProfile.insert({
    data: {
      userId: vendorUser.id,
      languages: ['Hindi'],
      specializations: ['Mundan'],
      verificationStatus: 'VERIFIED',
    },
  });
  const listing = await db.listing.insert({
    data: {
      vendorId: vendor.id,
      title: 'MUNDAN ceremony',
      description: 'Test service',
      category: 'Pooja',
      price: 1000,
    },
  });
  return { vendorUser, customer, vendor, listing };
}

test('database validators, nullable unique indexes, references and deletion rules', () =>
  isolated(async (db) => {
    const { vendorUser, customer, vendor, listing } = await fixtures(db);
    assert.equal(customer.email, null);
    assert.equal(vendorUser.email, null);
    await assert.rejects(
      db.user.insert({ data: { phone: customer.phone } }),
      isDuplicateKey,
    );
    await db.user.update({
      filter: { id: customer.id },
      data: { email: 'unique@example.test' },
    });
    await assert.rejects(
      db.user.update({
        filter: { id: vendorUser.id },
        data: { email: 'unique@example.test' },
      }),
      isDuplicateKey,
    );
    await assert.rejects(
      db.vendorProfile.insert({ data: { userId: 'missing' } }),
      /does not exist/,
    );
    await assert.rejects(
      db.database
        .collection('user')
        .insertOne({
          _id: 'invalid',
          phone: '9000000004',
          role: 'ROOT',
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      (error) => error.code === 121,
    );
    await assert.rejects(
      db.listing.update({
        filter: { id: listing.id },
        data: { status: 'UNKNOWN' },
      }),
      (error) => error.code === 121,
    );
    const data = {
      name: 'Legacy Panda',
      phone: '9000000005',
      photoUrl: 'test',
      languages: [],
      specialities: [],
    };
    await db.panda.insert({ data });
    await db.panda.insert({ data: { ...data, phone: '9000000006' } });
    const ownedPanda = await db.panda.insert({
      data: { ...data, phone: '9000000007', vendorId: vendor.id },
    });
    const slot = await db.availabilitySlot.insert({
      data: {
        vendorId: vendor.id,
        date: new Date(),
        startTime: new Date(),
        endTime: new Date(),
      },
    });
    const booking = await db.booking.insert({
      data: {
        userId: customer.id,
        vendorId: vendor.id,
        listingId: listing.id,
        slotId: slot.id,
        priceAgreed: 1000,
        scheduledDate: new Date(),
      },
    });
    const message = await db.message.insert({
      data: {
        bookingId: booking.id,
        senderId: customer.id,
        receiverId: vendorUser.id,
        message: 'Keep this message',
      },
    });
    await assert.rejects(
      db.listing.delete({ filter: { id: listing.id } }),
      /still referenced/,
    );
    await assert.rejects(
      db.user.delete({ filter: { id: vendorUser.id } }),
      /still referenced/,
    );
    assert.ok(await db.vendorProfile.findOne({ filter: { id: vendor.id } }));
    await db.availabilitySlot.delete({ filter: { id: slot.id } });
    assert.equal(
      (await db.booking.findOne({ filter: { id: booking.id } })).slotId,
      null,
    );
    await db.booking.delete({ filter: { id: booking.id } });
    assert.equal(
      (await db.message.findOne({ filter: { id: message.id } })).bookingId,
      null,
    );
    await db.user.delete({ filter: { id: vendorUser.id } });
    assert.equal(
      (await db.panda.findOne({ filter: { id: ownedPanda.id } })).vendorId,
      null,
    );
    assert.equal(await db.vendorProfile.count(), 0);
    assert.equal(await db.listing.count(), 0);
  }));

test('a concurrent referenced-record deletion and child insert cannot leave an orphan', () =>
  isolated(async (db) => {
    const { vendor, listing } = await fixtures(db);
    const customer = await db.user.insert({ data: { phone: '9000000025' } });
    const results = await Promise.allSettled([
      db.user.delete({ filter: { id: customer.id } }),
      db.booking.insert({
        data: {
          userId: customer.id,
          vendorId: vendor.id,
          listingId: listing.id,
          priceAgreed: 1000,
          scheduledDate: new Date(),
        },
      }),
    ]);
    assert.equal(
      results.filter((result) => result.status === 'fulfilled').length,
      1,
    );
    const bookings = await db.booking.find({ filter: { userId: customer.id } });
    const savedCustomer = await db.user.findOne({
      filter: { id: customer.id },
    });
    assert.equal(Boolean(savedCustomer), bookings.length === 1);
  }));

test('slot claims roll back on conflict; cancelled schedules and null slots remain reusable', () =>
  isolated(async (db) => {
    const { customer, vendor, listing } = await fixtures(db);
    const scheduledDate = '2035-10-10T11:00:00+05:30';
    const payload = {
      vendorId: vendor.id,
      listingId: listing.id,
      scheduledDate,
      groupSize: 1,
      customerName: 'Customer',
      customerPhone: customer.phone,
      location: 'Temple',
    };
    const service = new BookingsService(db);
    await service.create(customer.id, payload);
    const slot = await db.availabilitySlot.insert({
      data: {
        vendorId: vendor.id,
        date: new Date('2035-10-10T00:00:00Z'),
        startTime: new Date('1970-01-01T11:00:00Z'),
        endTime: new Date('1970-01-01T12:00:00Z'),
      },
    });
    await assert.rejects(
      service.create(customer.id, { ...payload, slotId: slot.id }),
      /already booked/,
    );
    assert.equal(
      (await db.availabilitySlot.findOne({ filter: { id: slot.id } })).isBooked,
      false,
    );
    await assert.rejects(
      db.transaction(async (tx) => {
        await tx.user.insert({ data: { phone: '9000000010' } });
        throw new Error('force rollback');
      }),
      /force rollback/,
    );
    assert.equal(await db.user.count({ filter: { phone: '9000000010' } }), 0);
    for (let minute = 1; minute < 3; minute++)
      await service.create(customer.id, {
        ...payload,
        scheduledDate: scheduledDate.replace('11:00', `11:0${minute}`),
      });
    assert.equal(await db.booking.count(), 3);
  }));

test('concurrent reviews preserve average rating, one review per booking and public search behavior', () =>
  isolated(async (db) => {
    const { customer, vendor, listing } = await fixtures(db);
    const bookings = [];
    for (let i = 0; i < 2; i++)
      bookings.push(
        await db.booking.insert({
          data: {
            userId: customer.id,
            vendorId: vendor.id,
            listingId: listing.id,
            status: 'COMPLETED',
            priceAgreed: 1000,
            scheduledDate: new Date(Date.now() - (i + 1) * 60000),
          },
        }),
      );
    const reviews = new ReviewsService(db);
    await Promise.all(
      bookings.map((booking, index) =>
        reviews.create(customer.id, {
          bookingId: booking.id,
          rating: index ? 5 : 1,
        }),
      ),
    );
    assert.equal(
      (await db.vendorProfile.findOne({ filter: { id: vendor.id } })).avgRating,
      3,
    );
    await assert.rejects(
      reviews.create(customer.id, { bookingId: bookings[0].id, rating: 5 }),
      /already|पहले/,
    );
    const vendors = new VendorsService(db);
    assert.equal(
      (
        await vendors.search({
          category: 'mundan',
          language: 'Hindi',
          minPrice: 0,
          maxPrice: 1000,
          minRating: 3,
        })
      ).length,
      1,
    );
    assert.equal((await vendors.search({ maxPrice: 999 })).length, 0);
    assert.equal((await vendors.search({ language: 'English' })).length, 0);
    assert.equal((await vendors.search({ category: 'mundan', language: 'हिन्दी', minRating: 3 })).length, 1);
    assert.equal((await vendors.search({ category: 'mundan', language: 'हिंदी', minRating: 4 })).length, 0);
    assert.equal((await vendors.search({ minRating: 4 })).length, 0);
    await assert.rejects(vendors.search({ minPrice: -1 }), /Invalid search/);
    const publicProfile = await vendors.findOne(vendor.id);
    assert.equal(publicProfile.reviews.length, 2);
    assert.ok(publicProfile.reviews[0].user.id);
    assert.ok(!Object.hasOwn(publicProfile, 'aadhaarDocUrl'));
    const payments = new PaymentsService(db);
    for (const booking of bookings)
      await db.payment.insert({
        data: {
          bookingId: booking.id,
          amount: 1000,
          commissionAmount: 150,
          vendorPayoutAmount: 850,
        },
      });
    assert.equal(
      (await payments.releaseVendorPayout(bookings[0].id)).status,
      'PAYOUT_RELEASED',
    );
    const analytics = await new AdminService(db).getAnalytics();
    assert.equal(analytics.gmv, 2000);
    assert.equal(analytics.totalUsers, 1);
    assert.equal(analytics.totalVendors, 1);
    assert.equal(analytics.totalBookings, 2);
    assert.equal(analytics.recentBookings[0].listing.title, listing.title);
  }));

test('payment commission honors runtime configuration, including zero, and rejects invalid rates', () =>
  isolated(async db => {
    const { customer, vendor, listing } = await fixtures(db);
    const previous = process.env.COMMISSION_RATE;
    const payments = new PaymentsService(db);
    try {
      for (const [index, rate] of ['0.25', '0', 'invalid'].entries()) {
        const booking = await db.booking.insert({ data: {
          userId: customer.id, vendorId: vendor.id, listingId: listing.id,
          status: 'CONFIRMED', priceAgreed: 1000,
          scheduledDate: new Date(Date.now() + (index + 1) * 60000),
        } });
        process.env.COMMISSION_RATE = rate;
        if (rate === 'invalid') {
          await assert.rejects(payments.createOrder(customer.id, booking.id), /COMMISSION_RATE/);
          assert.equal(await db.payment.count({ filter: { bookingId: booking.id } }), 0);
        } else {
          const payment = await payments.createOrder(customer.id, booking.id);
          assert.equal(payment.commissionAmount, 1000 * Number(rate));
          assert.equal(payment.vendorPayoutAmount, 1000 - payment.commissionAmount);
        }
      }
    } finally {
      if (previous === undefined) delete process.env.COMMISSION_RATE;
      else process.env.COMMISSION_RATE = previous;
    }
  }));

function legacySnapshot() {
  const snapshot = Object.fromEntries(
    Object.keys(modelDefinitions).map((name) => [name, []]),
  );
  const createdAt = '2026-10-01T12:00:00+00:00';
  const timestamps = { createdAt, updatedAt: createdAt };
  snapshot.user = [
    { id: 'legacy-user', phone: '9000000030', role: 'USER', ...timestamps },
    {
      id: 'legacy-vendor-user',
      phone: '9000000031',
      role: 'VENDOR',
      ...timestamps,
    },
  ];
  snapshot.vendorProfile = [
    {
      id: 'legacy-vendor',
      userId: 'legacy-vendor-user',
      languages: ['Hindi'],
      specializations: ['Mundan'],
      dateOfBirth: '1990-01-01',
      bankAccountDetails: { account: 'retained' },
      aadhaarDocUrl: 'private-document',
      ...timestamps,
    },
  ];
  snapshot.listing = [
    {
      id: 'legacy-listing',
      vendorId: 'legacy-vendor',
      title: 'Mundan',
      category: 'Pooja',
      description: 'Legacy service',
      price: 500,
      ...timestamps,
    },
  ];
  snapshot.availabilitySlot = [
    {
      id: 'legacy-slot',
      vendorId: 'legacy-vendor',
      date: '2026-10-01',
      startTime: '11:00:00',
      endTime: '12:00:00',
      isBooked: true,
      createdAt,
    },
  ];
  snapshot.booking = [
    {
      id: 'legacy-booking',
      userId: 'legacy-user',
      vendorId: 'legacy-vendor',
      listingId: 'legacy-listing',
      slotId: 'legacy-slot',
      status: 'COMPLETED',
      priceAgreed: 500,
      scheduledDate: createdAt,
      ...timestamps,
    },
  ];
  snapshot.payment = [
    {
      id: 'legacy-payment',
      bookingId: 'legacy-booking',
      amount: 500,
      commissionAmount: 75,
      vendorPayoutAmount: 425,
      ...timestamps,
    },
  ];
  snapshot.review = [
    {
      id: 'legacy-review',
      bookingId: 'legacy-booking',
      userId: 'legacy-user',
      vendorId: 'legacy-vendor',
      rating: 5,
      createdAt,
    },
  ];
  snapshot.message = [
    {
      id: 'legacy-message',
      bookingId: 'legacy-booking',
      senderId: 'legacy-user',
      receiverId: 'legacy-vendor-user',
      message: 'Preserved message',
      createdAt,
    },
  ];
  snapshot.panda = [
    {
      id: 'legacy-panda',
      vendorId: 'legacy-vendor',
      name: 'Legacy Panda',
      phone: '9000000031',
      photoUrl: 'legacy-photo',
      languages: ['Hindi'],
      specialities: ['Mundan'],
      ...timestamps,
    },
  ];
  return snapshot;
}

test('all nine collections import atomically with original IDs, dates, KYC and JWT subjects', () =>
  isolated(async (db) => {
    const snapshot = legacySnapshot();
    const normalized = normalizeSnapshot(snapshot);
    assert.equal(
      normalized.availabilitySlot[0].startTime.toISOString(),
      '1970-01-01T11:00:00.000Z',
    );
    assert.equal(
      normalized.vendorProfile[0].dateOfBirth.toISOString(),
      '1990-01-01T00:00:00.000Z',
    );
    const broken = structuredClone(snapshot);
    broken.booking[0].userId = 'missing';
    assert.throws(() => normalizeSnapshot(broken), /Broken reference/);
    await importSnapshot(db, snapshot);
    assert.equal(
      await db.user.count(),
      0,
      'dry run must roll back every write',
    );
    const invalid = structuredClone(snapshot);
    invalid.user[1].phone = invalid.user[0].phone;
    await assert.rejects(importSnapshot(db, invalid, true), isDuplicateKey);
    assert.equal(
      await db.user.count(),
      0,
      'failed import must roll back every write',
    );
    const counts = await importSnapshot(db, snapshot, true);
    for (const [name, count] of Object.entries(counts))
      assert.equal(await db.repository(name).count(), count);
    await assert.rejects(importSnapshot(db, snapshot, true), /not empty/);
    const booking = await db.booking.findOne({
      filter: { id: 'legacy-booking' },
      expand: { listing: true, payment: true, review: true, messages: true },
    });
    assert.equal(booking.payment.id, 'legacy-payment');
    assert.equal(booking.review.rating, 5);
    assert.equal(booking.messages[0].message, 'Preserved message');
    const vendor = await db.vendorProfile.findOne({
      filter: { id: 'legacy-vendor' },
    });
    assert.equal(vendor.aadhaarDocUrl, 'private-document');
    assert.deepEqual(vendor.bankAccountDetails, { account: 'retained' });
    const secret = 'test-secret';
    const jwt = new JwtService({ secret });
    const token = jwt.sign({
      sub: 'legacy-user',
      phone: '9000000030',
      role: 'USER',
    });
    await db.onModuleDestroy();
    const fresh = new DatabaseService();
    try {
      await fresh.onModuleInit();
      const auth = new AuthService(fresh, jwt);
      assert.equal((await auth.me(jwt.verify(token).sub)).id, 'legacy-user');
      assert.equal(
        (await fresh.booking.findOne({ filter: { id: 'legacy-booking' } }))
          .listingId,
        'legacy-listing',
      );
    } finally {
      await fresh.onModuleDestroy();
    }
  }));

test('demo OTP works in production while payment and unsigned webhook guards remain enforced', () =>
  isolated(async (db) => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const otpResult = await new AuthService(
        db,
        new JwtService(),
      ).requestOtp('9000000099');
      assert.equal(otpResult.otp, '123456');
      const payments = new PaymentsService(db);
      await assert.rejects(
        payments.createOrder('unknown', 'unknown'),
        /not configured/,
      );
      await assert.rejects(payments.handleWebhook({}), /not configured/);
    } finally {
      process.env.NODE_ENV = previous;
    }
  }));
