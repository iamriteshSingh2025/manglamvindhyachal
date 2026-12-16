import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseService } from '../dist/database/database.service.js';
import { VendorsService } from '../dist/vendors/vendors.service.js';
import { PaymentsService } from '../dist/payments/payments.service.js';

if (!process.env.TEST_MONGODB_URI || !/^mangalam_qa_[a-f0-9]{24}$/.test(process.env.TEST_MONGODB_DB || '')) {
  throw new Error('Run through test:atlas using its disposable database.');
}
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
process.env.MONGODB_DB = process.env.TEST_MONGODB_DB;

test('Atlas search aliases and configured payment commission work with persisted records', async () => {
  const db = new DatabaseService();
  const previousRate = process.env.COMMISSION_RATE;
  try {
    await db.onModuleInit();
    const customer = await db.user.insert({ data: { phone: '9878999901' } });
    const owner = await db.user.insert({ data: { phone: '9878999902', role: 'VENDOR' } });
    const vendor = await db.vendorProfile.insert({ data: { userId: owner.id, verificationStatus: 'VERIFIED', languages: ['हिन्दी'], specializations: ['Mundan'] } });
    const listing = await db.listing.insert({ data: { vendorId: vendor.id, title: 'Mundan Pooja', description: 'Atlas regression fixture', category: 'Pooja', price: 1000 } });
    const search = new VendorsService(db);
    for (const language of ['Hindi', 'हिंदी', 'हिन्दी']) {
      const results = await search.search({ category: 'mundan', language, minPrice: 1000, maxPrice: 1000 });
      assert.ok(results.some(result => result.id === vendor.id));
    }
    const booking = await db.booking.insert({ data: { userId: customer.id, vendorId: vendor.id, listingId: listing.id, scheduledDate: new Date(Date.now() + 3600000), priceAgreed: 1000, status: 'CONFIRMED' } });
    process.env.COMMISSION_RATE = '0.25';
    const payment = await new PaymentsService(db).createOrder(customer.id, booking.id);
    assert.equal(payment.commissionAmount, 250);
    assert.equal(payment.vendorPayoutAmount, 750);
    const persisted = await db.payment.findOne({ filter: { bookingId: booking.id } });
    assert.equal(persisted.id, payment.id);
    assert.equal(persisted.commissionAmount, 250);
  } finally {
    if (previousRate === undefined) delete process.env.COMMISSION_RATE;
    else process.env.COMMISSION_RATE = previousRate;
    await db.onModuleDestroy();
  }
});
