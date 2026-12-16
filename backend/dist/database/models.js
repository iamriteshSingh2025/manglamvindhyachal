export var Role;
(function (Role) {
    Role["USER"] = "USER";
    Role["VENDOR"] = "VENDOR";
    Role["ADMIN"] = "ADMIN";
})(Role || (Role = {}));
export var VerificationStatus;
(function (VerificationStatus) {
    VerificationStatus["PENDING"] = "PENDING";
    VerificationStatus["VERIFIED"] = "VERIFIED";
    VerificationStatus["REJECTED"] = "REJECTED";
})(VerificationStatus || (VerificationStatus = {}));
export var BookingStatus;
(function (BookingStatus) {
    BookingStatus["PENDING"] = "PENDING";
    BookingStatus["CONFIRMED"] = "CONFIRMED";
    BookingStatus["COMPLETED"] = "COMPLETED";
    BookingStatus["CANCELLED"] = "CANCELLED";
    BookingStatus["DISPUTED"] = "DISPUTED";
})(BookingStatus || (BookingStatus = {}));
const text = { bsonType: 'string' };
const optionalText = { bsonType: ['string', 'null'] };
const date = { bsonType: 'date' };
const number = { bsonType: ['double', 'int', 'long', 'decimal'] };
const optionalNumber = { bsonType: [...number.bsonType, 'null'] };
const integer = { ...number, multipleOf: 1 };
const optionalInteger = { ...optionalNumber, multipleOf: 1 };
const strings = { bsonType: 'array', items: text };
const enumeration = (values) => ({
    bsonType: 'string',
    enum: values,
});
const unique = (field, nullable = false) => ({
    key: { [field]: 1 },
    unique: true,
    ...(nullable && {
        partialFilterExpression: { [field]: { $type: 'string' } },
    }),
});
export const models = {
    user: {
        fields: {
            phone: text,
            email: optionalText,
            name: optionalText,
            role: enumeration(Object.values(Role)),
        },
        required: ['phone', 'role'],
        defaults: { email: null, name: null, role: Role.USER },
        updated: true,
        indexes: [unique('phone'), unique('email', true)],
        relations: {
            vendorProfile: { model: 'vendorProfile', local: 'id', foreign: 'userId' },
            bookingsAsUser: {
                model: 'booking',
                local: 'id',
                foreign: 'userId',
                many: true,
            },
            reviews: { model: 'review', local: 'id', foreign: 'userId', many: true },
            sentMessages: {
                model: 'message',
                local: 'id',
                foreign: 'senderId',
                many: true,
            },
        },
    },
    vendorProfile: {
        fields: {
            userId: text,
            lineageDetails: optionalText,
            bio: optionalText,
            languages: strings,
            yearsExperience: optionalInteger,
            specializations: strings,
            photoUrl: optionalText,
            videoIntroUrl: optionalText,
            verificationStatus: enumeration(Object.values(VerificationStatus)),
            aadhaarDocUrl: optionalText,
            selfieUrl: optionalText,
            bankAccountDetails: {},
            dateOfBirth: { bsonType: ['date', 'null'] },
            address: optionalText,
            identityType: optionalText,
            identityLastFour: optionalText,
            avgRating: optionalNumber,
        },
        required: ['userId', 'languages', 'specializations', 'verificationStatus'],
        defaults: {
            lineageDetails: null,
            bio: null,
            languages: [],
            yearsExperience: null,
            specializations: [],
            photoUrl: null,
            videoIntroUrl: null,
            verificationStatus: 'PENDING',
            aadhaarDocUrl: null,
            selfieUrl: null,
            bankAccountDetails: null,
            dateOfBirth: null,
            address: null,
            identityType: null,
            identityLastFour: null,
            avgRating: null,
        },
        updated: true,
        indexes: [
            unique('userId'),
            { key: { verificationStatus: 1, avgRating: -1 } },
        ],
        references: { userId: 'user' },
        relations: {
            user: { model: 'user', local: 'userId', foreign: 'id' },
            listings: {
                model: 'listing',
                local: 'id',
                foreign: 'vendorId',
                many: true,
            },
            availabilitySlots: {
                model: 'availabilitySlot',
                local: 'id',
                foreign: 'vendorId',
                many: true,
            },
            bookingsAsVendor: {
                model: 'booking',
                local: 'id',
                foreign: 'vendorId',
                many: true,
            },
            reviews: {
                model: 'review',
                local: 'id',
                foreign: 'vendorId',
                many: true,
            },
            panda: { model: 'panda', local: 'id', foreign: 'vendorId' },
        },
    },
    listing: {
        fields: {
            vendorId: text,
            type: enumeration(['SERVICE', 'PRODUCT']),
            title: text,
            description: text,
            category: text,
            price: number,
            priceType: enumeration(['FIXED', 'STARTING_FROM', 'QUOTE_ONLY']),
            durationMinutes: optionalInteger,
            includesSamagri: { bsonType: 'bool' },
            maxGroupSize: optionalInteger,
            status: enumeration(['ACTIVE', 'PAUSED']),
            photos: strings,
        },
        required: [
            'vendorId',
            'type',
            'title',
            'description',
            'category',
            'price',
            'priceType',
            'includesSamagri',
            'status',
            'photos',
        ],
        defaults: {
            type: 'SERVICE',
            priceType: 'FIXED',
            durationMinutes: null,
            includesSamagri: false,
            maxGroupSize: null,
            status: 'ACTIVE',
            photos: [],
        },
        updated: true,
        indexes: [
            { key: { vendorId: 1, status: 1 } },
            { key: { category: 1, price: 1 } },
        ],
        references: { vendorId: 'vendorProfile' },
        relations: {
            vendor: { model: 'vendorProfile', local: 'vendorId', foreign: 'id' },
            bookings: {
                model: 'booking',
                local: 'id',
                foreign: 'listingId',
                many: true,
            },
        },
    },
    availabilitySlot: {
        fields: {
            vendorId: text,
            date,
            startTime: date,
            endTime: date,
            isBooked: { bsonType: 'bool' },
        },
        required: ['vendorId', 'date', 'startTime', 'endTime', 'isBooked'],
        defaults: { isBooked: false },
        indexes: [{ key: { vendorId: 1, date: 1, startTime: 1 } }],
        references: { vendorId: 'vendorProfile' },
        relations: {
            vendor: { model: 'vendorProfile', local: 'vendorId', foreign: 'id' },
            booking: { model: 'booking', local: 'id', foreign: 'slotId' },
        },
    },
    booking: {
        fields: {
            userId: text,
            vendorId: text,
            listingId: text,
            slotId: optionalText,
            status: enumeration(Object.values(BookingStatus)),
            performedOnBehalfOf: optionalText,
            groupSize: integer,
            priceAgreed: number,
            scheduledDate: date,
            customerName: optionalText,
            customerPhone: optionalText,
            location: optionalText,
            notes: optionalText,
        },
        required: [
            'userId',
            'vendorId',
            'listingId',
            'status',
            'groupSize',
            'priceAgreed',
            'scheduledDate',
        ],
        defaults: {
            slotId: null,
            status: 'PENDING',
            performedOnBehalfOf: null,
            groupSize: 1,
            customerName: null,
            customerPhone: null,
            location: null,
            notes: null,
        },
        updated: true,
        indexes: [
            unique('slotId', true),
            { key: { vendorId: 1, scheduledDate: 1 } },
            {
                name: 'booking_vendor_schedule_active',
                key: { vendorId: 1, scheduledDate: 1 },
                unique: true,
                partialFilterExpression: {
                    status: { $in: ['PENDING', 'CONFIRMED', 'COMPLETED', 'DISPUTED'] },
                },
            },
            { key: { userId: 1, createdAt: -1 } },
        ],
        references: {
            userId: 'user',
            vendorId: 'vendorProfile',
            listingId: 'listing',
            slotId: 'availabilitySlot',
        },
        relations: {
            user: { model: 'user', local: 'userId', foreign: 'id' },
            vendor: { model: 'vendorProfile', local: 'vendorId', foreign: 'id' },
            listing: { model: 'listing', local: 'listingId', foreign: 'id' },
            slot: { model: 'availabilitySlot', local: 'slotId', foreign: 'id' },
            payment: { model: 'payment', local: 'id', foreign: 'bookingId' },
            review: { model: 'review', local: 'id', foreign: 'bookingId' },
            messages: {
                model: 'message',
                local: 'id',
                foreign: 'bookingId',
                many: true,
            },
        },
    },
    payment: {
        fields: {
            bookingId: text,
            amount: number,
            commissionAmount: number,
            vendorPayoutAmount: number,
            gatewayTxnId: optionalText,
            status: enumeration(['CAPTURED', 'REFUNDED', 'PAYOUT_RELEASED']),
        },
        required: [
            'bookingId',
            'amount',
            'commissionAmount',
            'vendorPayoutAmount',
            'status',
        ],
        defaults: { gatewayTxnId: null, status: 'CAPTURED' },
        updated: true,
        indexes: [unique('bookingId')],
        references: { bookingId: 'booking' },
        relations: {
            booking: { model: 'booking', local: 'bookingId', foreign: 'id' },
        },
    },
    review: {
        fields: {
            bookingId: text,
            userId: text,
            vendorId: text,
            rating: { ...number, minimum: 1, maximum: 5, multipleOf: 1 },
            comment: optionalText,
        },
        required: ['bookingId', 'userId', 'vendorId', 'rating'],
        defaults: { comment: null },
        indexes: [unique('bookingId'), { key: { vendorId: 1, createdAt: -1 } }],
        references: {
            bookingId: 'booking',
            userId: 'user',
            vendorId: 'vendorProfile',
        },
        relations: {
            booking: { model: 'booking', local: 'bookingId', foreign: 'id' },
            user: { model: 'user', local: 'userId', foreign: 'id' },
            vendor: { model: 'vendorProfile', local: 'vendorId', foreign: 'id' },
        },
    },
    message: {
        fields: {
            bookingId: optionalText,
            senderId: text,
            receiverId: text,
            message: text,
        },
        required: ['senderId', 'receiverId', 'message'],
        defaults: { bookingId: null },
        indexes: [{ key: { bookingId: 1, createdAt: 1 } }],
        references: { bookingId: 'booking', senderId: 'user' },
        relations: {
            booking: { model: 'booking', local: 'bookingId', foreign: 'id' },
            sender: { model: 'user', local: 'senderId', foreign: 'id' },
        },
    },
    panda: {
        fields: {
            vendorId: optionalText,
            name: text,
            phone: text,
            email: optionalText,
            photoUrl: text,
            bio: optionalText,
            languages: strings,
            experience: optionalInteger,
            specialities: strings,
            status: text,
        },
        required: [
            'name',
            'phone',
            'photoUrl',
            'languages',
            'specialities',
            'status',
        ],
        defaults: {
            vendorId: null,
            email: null,
            bio: null,
            languages: [],
            experience: null,
            specialities: [],
            status: 'APPROVED',
        },
        updated: true,
        indexes: [
            unique('phone'),
            unique('vendorId', true),
            { key: { createdAt: -1 } },
        ],
        references: { vendorId: 'vendorProfile' },
        relations: {
            vendor: { model: 'vendorProfile', local: 'vendorId', foreign: 'id' },
        },
    },
};
export const modelDefinitions = models;
export function validatorFor(name) {
    const model = modelDefinitions[name];
    return {
        $jsonSchema: {
            bsonType: 'object',
            required: [
                '_id',
                'createdAt',
                ...model.required,
                ...(model.updated ? ['updatedAt'] : []),
            ],
            additionalProperties: false,
            properties: {
                _id: text,
                _version: number,
                createdAt: date,
                ...(model.updated && { updatedAt: date }),
                ...model.fields,
            },
        },
    };
}
//# sourceMappingURL=models.js.map