import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users — Strictly 3 Roles: 'seller' | 'operator' | 'customer'
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    phone: text('phone').default(''),
    role: text('role').notNull().default('customer'), // 'seller' | 'operator' | 'customer'
    preferredLanguage: text('preferred_language').notNull().default('en'), // 'en' | 'ne'
    isVerified: boolean('is_verified').notNull().default(false),
    // Operator verification credentials
    drivingLicenseNumber: text('driving_license_number').default(''),
    nagariktaNumber: text('nagarikta_number').default(''),
    vehicleNumberPlate: text('vehicle_number_plate').default(''),
    operatorVerificationStatus: text('operator_verification_status').notNull().default('unverified'), // 'unverified' | 'pending' | 'verified'
    // Onboarding & referral reward incentive
    referralCode: text('referral_code').notNull().default(''),
    referredByCode: text('referred_by_code').default(''),
    rewardBalanceNpr: integer('reward_balance_npr').notNull().default(500),
    // Seller reputation
    ratingAvg: doublePrecision('rating_avg').notNull().default(4.8),
    totalReviews: integer('total_reviews').notNull().default(0),
    isSuspended: boolean('is_suspended').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_role_idx').on(table.role),
    index('users_email_idx').on(table.email),
    index('users_phone_idx').on(table.phone),
  ]
);

// 2. OTP Verification Challenges (Login, Pickup, Delivery)
export const otpChallenges = pgTable('otp_challenges', {
  id: serial('id').primaryKey(),
  identifier: text('identifier').notNull(), // phone or email
  channel: text('channel').notNull().default('phone'), // 'phone' | 'email'
  purpose: text('purpose').notNull().default('login'), // 'login' | 'pickup' | 'delivery'
  code: text('code').notNull(),
  targetRole: text('target_role').notNull().default('customer'),
  relatedBookingId: integer('related_booking_id'),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. User Profiles
export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  profileType: text('profile_type').notNull().default('personal'), // 'personal' | 'business' | 'farmer'
  businessName: text('business_name').default(''),
  district: text('district').default('Kathmandu'),
  city: text('city').default('Kathmandu'),
  address: text('address').default(''),
  panVatNumber: text('pan_vat_number').default(''),
  savedRoutes: jsonb('saved_routes').$type<Array<{ origin: string; destination: string }>>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Transport Companies / Driver Fleet Profiles
export const transportCompanies = pgTable(
  'transport_companies',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    companyName: text('company_name').notNull(),
    registrationNumber: text('registration_number').notNull(),
    panNumber: text('pan_number').default(''),
    headquartersCity: text('headquarters_city').notNull(),
    contactPhone: text('contact_phone').notNull(),
    verificationStatus: text('verification_status').notNull().default('pending'), // 'pending' | 'verified' | 'rejected'
    verifiedAt: timestamp('verified_at'),
    totalEarningsNpr: integer('total_earnings_npr').notNull().default(0),
    ratingAvg: doublePrecision('rating_avg').notNull().default(0),
    totalReviews: integer('total_reviews').notNull().default(0),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('transport_companies_status_idx').on(table.verificationStatus),
  ]
);

// 5. Vehicles
export const vehicles = pgTable(
  'vehicles',
  {
    id: serial('id').primaryKey(),
    operatorId: integer('operator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    companyId: integer('company_id')
      .references(() => transportCompanies.id, { onDelete: 'cascade' })
      .notNull(),
    registrationNumber: text('registration_number').notNull().unique(),
    vehicleType: text('vehicle_type').notNull(),
    makeModel: text('make_model').notNull(),
    maxCapacityKg: integer('max_capacity_kg').notNull(),
    availableCapacityKg: integer('available_capacity_kg').notNull(),
    lengthCm: integer('length_cm').notNull().default(420),
    widthCm: integer('width_cm').notNull().default(190),
    heightCm: integer('height_cm').notNull().default(190),
    volumeM3: doublePrecision('volume_m3').notNull().default(15),
    photoUrl: text('photo_url').notNull(),
    approvalStatus: text('approval_status').notNull().default('approved'), // 'pending' | 'approved' | 'rejected'
    isRefrigerated: boolean('is_refrigerated').notNull().default(false),
    handlesFragile: boolean('handles_fragile').notNull().default(true),
    handlesAgricultural: boolean('handles_agricultural').notNull().default(true),
    currentCity: text('current_city').notNull(),
    ratingAvg: doublePrecision('rating_avg').notNull().default(4.8),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('vehicles_operator_idx').on(table.operatorId),
    index('vehicles_type_idx').on(table.vehicleType),
  ]
);

// 6. Vehicle Documents
export const vehicleDocuments = pgTable('vehicle_documents', {
  id: serial('id').primaryKey(),
  vehicleId: integer('vehicle_id')
    .references(() => vehicles.id, { onDelete: 'cascade' })
    .notNull(),
  docType: text('doc_type').notNull(), // 'driving_license' | 'nagarikta' | 'bluebook' | 'route_permit'
  documentNumber: text('document_number').notNull(),
  fileName: text('file_name').notNull(),
  fileDataUrl: text('file_data_url').default(''),
  status: text('status').notNull().default('verified'),
  reviewedBy: integer('reviewed_by').references(() => users.id),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Vehicle Routes
export const vehicleRoutes = pgTable(
  'vehicle_routes',
  {
    id: serial('id').primaryKey(),
    vehicleId: integer('vehicle_id')
      .references(() => vehicles.id, { onDelete: 'cascade' })
      .notNull(),
    operatorId: integer('operator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    originCity: text('origin_city').notNull(),
    destinationCity: text('destination_city').notNull(),
    returnOriginCity: text('return_origin_city').notNull(),
    returnDestinationCity: text('return_destination_city').notNull(),
    outboundDepartureDate: text('outbound_departure_date').notNull(),
    returnDepartureDate: text('return_departure_date').notNull(),
    estimatedArrivalDate: text('estimated_arrival_date').notNull(),
    availableReturnCapacityKg: integer('available_return_capacity_kg').notNull(),
    pricingModel: text('pricing_model').notNull().default('per_kg'),
    ratePerKgNpr: integer('rate_per_kg_npr').notNull().default(8),
    fixedPriceNpr: integer('fixed_price_npr').notNull().default(18000),
    minPriceNpr: integer('min_price_npr').notNull().default(10000),
    minBookingKg: integer('min_booking_kg').notNull().default(200),
    isNegotiable: boolean('is_negotiable').notNull().default(true),
    routeDistanceKm: integer('route_distance_km').notNull().default(200),
    status: text('status').notNull().default('scheduled'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('vehicle_routes_return_idx').on(table.returnOriginCity, table.returnDestinationCity),
    index('vehicle_routes_status_idx').on(table.status),
    index('vehicle_routes_operator_idx').on(table.operatorId),
  ]
);

// 8. Produce & Cargo Listings (posted by Sellers, browsed by Customers & Operators)
export const cargoRequests = pgTable(
  'cargo_requests',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id') // sellerId / ownerId
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    pickupCity: text('pickup_city').notNull(),
    deliveryCity: text('delivery_city').notNull(),
    pickupAddress: text('pickup_address').default(''),
    deliveryAddress: text('delivery_address').default(''),
    weightKg: integer('weight_kg').notNull(),
    volumeM3: doublePrecision('volume_m3').notNull().default(4),
    packageCount: integer('package_count').notNull().default(10),
    lengthCm: integer('length_cm').notNull().default(120),
    widthCm: integer('width_cm').notNull().default(100),
    heightCm: integer('height_cm').notNull().default(100),
    pickupDate: text('pickup_date').notNull(),
    deliveryDeadline: text('delivery_deadline').notNull(),
    budgetNpr: integer('budget_npr').notNull(),
    unitPricePerKgNpr: integer('unit_price_per_kg_npr').notNull().default(120),
    // Produce & Hygiene Tags
    ripenessPeriod: text('ripeness_period').notNull().default('optimal_2_4_days'), // 'just_harvested' | 'optimal_2_4_days' | 'immediate_1_2_days' | 'shelf_stable'
    coldStorageAvailable: boolean('cold_storage_available').notNull().default(false),
    antiRipenerStatus: text('anti_ripener_status').notNull().default('chemical_free'), // 'chemical_free' | 'organic_certified' | 'low_residue' | 'standard_disclosed'
    harvestDate: text('harvest_date').default(''),
    isFragile: boolean('is_fragile').notNull().default(false),
    isPerishable: boolean('is_perishable').notNull().default(true),
    requiresRefrigeration: boolean('requires_refrigeration').notNull().default(false),
    specialHandling: text('special_handling').default(''),
    status: text('status').notNull().default('open'), // 'open' | 'matched' | 'booked' | 'in_transit' | 'completed' | 'cancelled'
    moderationNotes: text('moderation_notes').default(''),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('cargo_requests_cities_idx').on(table.pickupCity, table.deliveryCity),
    index('cargo_requests_status_idx').on(table.status),
    index('cargo_requests_customer_idx').on(table.customerId),
  ]
);

// 9. Produce / Cargo Images
export const cargoImages = pgTable('cargo_images', {
  id: serial('id').primaryKey(),
  cargoRequestId: integer('cargo_request_id')
    .references(() => cargoRequests.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Bookings (links Seller + Operator + Customer with Hygiene & OTP Handshake)
export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    bookingCode: text('booking_code').notNull().unique(),
    cargoRequestId: integer('cargo_request_id')
      .references(() => cargoRequests.id, { onDelete: 'cascade' })
      .notNull(),
    vehicleRouteId: integer('vehicle_route_id')
      .references(() => vehicleRoutes.id, { onDelete: 'cascade' })
      .notNull(),
    vehicleId: integer('vehicle_id')
      .references(() => vehicles.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id') // buyer / shipper who placed booking
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sellerId: integer('seller_id') // produce seller
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    operatorId: integer('operator_id') // driver/operator
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    bookedWeightKg: integer('booked_weight_kg').notNull(),
    estimatedPriceNpr: integer('estimated_price_npr').notNull(),
    customerOfferNpr: integer('customer_offer_npr').notNull(),
    agreedPriceNpr: integer('agreed_price_npr').notNull(),
    matchScore: integer('match_score').notNull().default(0),
    matchSummary: text('match_summary').default(''),
    // Transfer Hygiene pre-trip verification
    hygieneVerified: boolean('hygiene_verified').notNull().default(false),
    hygieneChecklist: jsonb('hygiene_checklist')
      .$type<{
        sanitizedDeck: boolean;
        ventilatedOrColdChain: boolean;
        chemicalSeparation: boolean;
        cleanCratesConfirmed: boolean;
      }>()
      .default({
        sanitizedDeck: false,
        ventilatedOrColdChain: false,
        chemicalSeparation: false,
        cleanCratesConfirmed: false,
      }),
    hygieneVerifiedAt: timestamp('hygiene_verified_at'),
    // Pickup & Delivery OTP verification
    pickupOtp: text('pickup_otp').notNull().default('4821'),
    pickupOtpVerifiedAt: timestamp('pickup_otp_verified_at'),
    deliveryOtp: text('delivery_otp').notNull().default('9317'),
    deliveryOtpVerifiedAt: timestamp('delivery_otp_verified_at'),
    status: text('status').notNull().default('pending'),
    notes: text('notes').default(''),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('bookings_customer_idx').on(table.customerId),
    index('bookings_seller_idx').on(table.sellerId),
    index('bookings_operator_idx').on(table.operatorId),
    index('bookings_route_idx').on(table.vehicleRouteId),
    index('bookings_status_idx').on(table.status),
  ]
);

// 11. Booking Negotiations
export const bookingNegotiations = pgTable('booking_negotiations', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: integer('sender_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  senderRole: text('sender_role').notNull(),
  proposedPriceNpr: integer('proposed_price_npr').notNull(),
  message: text('message').default(''),
  action: text('action').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Shipments (with Interval-Ping Tracking & Live ETA)
export const shipments = pgTable('shipments', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  trackingNumber: text('tracking_number').notNull().unique(),
  vehicleId: integer('vehicle_id')
    .references(() => vehicles.id, { onDelete: 'cascade' })
    .notNull(),
  currentStatus: text('current_status').notNull().default('pickup_scheduled'),
  lastReportedCity: text('last_reported_city').notNull(),
  prevReportedLat: doublePrecision('prev_reported_lat').notNull().default(27.6833),
  prevReportedLng: doublePrecision('prev_reported_lng').notNull().default(84.4333),
  lastReportedLat: doublePrecision('last_reported_lat').notNull(),
  lastReportedLng: doublePrecision('last_reported_lng').notNull(),
  pingIntervalMinutes: integer('ping_interval_minutes').notNull().default(3),
  lastPingAt: timestamp('last_ping_at').defaultNow().notNull(),
  nextPingAt: timestamp('next_ping_at').defaultNow().notNull(),
  etaMinutes: integer('eta_minutes').notNull().default(180),
  locationSource: text('location_source').notNull().default('interval_ping'), // 'interval_ping' | 'manual_driver' | 'gps_hardware'
  isDelayed: boolean('is_delayed').notNull().default(false),
  estimatedDeliveryAt: text('estimated_delivery_at').notNull(),
  deliveredAt: timestamp('delivered_at'),
  confirmedByCustomerAt: timestamp('confirmed_by_customer_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 13. Shipment Updates
export const shipmentUpdates = pgTable('shipment_updates', {
  id: serial('id').primaryKey(),
  shipmentId: integer('shipment_id')
    .references(() => shipments.id, { onDelete: 'cascade' })
    .notNull(),
  updatedBy: integer('updated_by')
    .references(() => users.id)
    .notNull(),
  status: text('status').notNull(),
  locationName: text('location_name').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  sourceType: text('source_type').notNull().default('interval_ping'),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Payments
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  payerId: integer('payer_id')
    .references(() => users.id)
    .notNull(),
  payeeId: integer('payee_id')
    .references(() => users.id)
    .notNull(),
  amountNpr: integer('amount_npr').notNull(),
  platformFeeNpr: integer('platform_fee_npr').notNull(),
  netOperatorNpr: integer('net_operator_npr').notNull(),
  gateway: text('gateway').notNull().default('cash_on_delivery'),
  gatewayStatus: text('gateway_status').notNull().default('pending_settlement'),
  referenceNote: text('reference_note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Reviews (Seller & Operator Ratings and Reviews)
export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  reviewerId: integer('reviewer_id')
    .references(() => users.id)
    .notNull(),
  revieweeId: integer('reviewee_id')
    .references(() => users.id)
    .notNull(),
  reviewerRole: text('reviewer_role').notNull(), // 'customer' | 'seller' | 'operator'
  targetRole: text('target_role').notNull().default('seller'), // 'seller' | 'operator'
  rating: integer('rating').notNull(),
  comment: text('comment').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull().default('system'),
    relatedId: integer('related_id'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_idx').on(table.userId, table.isRead),
  ]
);

// 17. Emergency SOS Alerts
export const emergencyAlerts = pgTable('emergency_alerts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
  locationName: text('location_name').default('Prithvi Highway'),
  message: text('message').notNull(),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. Disputes
export const disputes = pgTable('disputes', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  raisedBy: integer('raised_by')
    .references(() => users.id)
    .notNull(),
  againstUserId: integer('against_user_id')
    .references(() => users.id)
    .notNull(),
  reason: text('reason').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'),
  resolutionNotes: text('resolution_notes').default(''),
  resolvedBy: integer('resolved_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

// 19. In-App Chat Conversations
export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    participantOneId: integer('participant_one_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    participantTwoId: integer('participant_two_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    vehicleRouteId: integer('vehicle_route_id').references(() => vehicleRoutes.id, { onDelete: 'set null' }),
    cargoRequestId: integer('cargo_request_id').references(() => cargoRequests.id, { onDelete: 'set null' }),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    subject: text('subject').notNull(),
    lastMessagePreview: text('last_message_preview').default(''),
    lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('conversations_p1_idx').on(table.participantOneId),
    index('conversations_p2_idx').on(table.participantTwoId),
    index('conversations_booking_idx').on(table.bookingId),
  ]
);

// 20. In-App Chat Messages
export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    proposedPriceNpr: integer('proposed_price_npr'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('messages_conv_idx').on(table.conversationId, table.createdAt),
    index('messages_unread_idx').on(table.conversationId, table.isRead),
  ]
);

// 21. Reports
export const cargoReports = pgTable('cargo_reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  targetType: text('target_type').notNull(),
  cargoRequestId: integer('cargo_request_id').references(() => cargoRequests.id, { onDelete: 'cascade' }),
  reportedUserId: integer('reported_user_id').references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  details: text('details').default(''),
  status: text('status').notNull().default('open'),
  adminNotes: text('admin_notes').default(''),
  reviewedBy: integer('reviewed_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

export const adminAnnouncements = pgTable('admin_announcements', {
  id: serial('id').primaryKey(),
  adminId: integer('admin_id').references(() => users.id).notNull(),
  audience: text('audience').notNull().default('all'),
  targetUserId: integer('target_user_id').references(() => users.id),
  title: text('title').notNull(),
  message: text('message').notNull(),
  recipientsCount: integer('recipients_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminCredentials = pgTable('admin_credentials', {
  id: serial('id').primaryKey(),
  keyName: text('key_name').notNull().unique(),
  passcodeHash: text('passcode_hash').notNull(),
  updatedBy: integer('updated_by').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(userProfiles, {
    fields: [users.id],
    references: [userProfiles.userId],
  }),
  company: one(transportCompanies, {
    fields: [users.id],
    references: [transportCompanies.userId],
  }),
  vehicles: many(vehicles),
  cargoRequests: many(cargoRequests),
  notifications: many(notifications),
}));

export const transportCompaniesRelations = relations(transportCompanies, ({ one, many }) => ({
  owner: one(users, {
    fields: [transportCompanies.userId],
    references: [users.id],
  }),
  vehicles: many(vehicles),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  operator: one(users, {
    fields: [vehicles.operatorId],
    references: [users.id],
  }),
  company: one(transportCompanies, {
    fields: [vehicles.companyId],
    references: [transportCompanies.id],
  }),
  documents: many(vehicleDocuments),
  routes: many(vehicleRoutes),
}));

export const vehicleRoutesRelations = relations(vehicleRoutes, ({ one, many }) => ({
  vehicle: one(vehicles, {
    fields: [vehicleRoutes.vehicleId],
    references: [vehicles.id],
  }),
  operator: one(users, {
    fields: [vehicleRoutes.operatorId],
    references: [users.id],
  }),
  bookings: many(bookings),
}));

export const cargoRequestsRelations = relations(cargoRequests, ({ one, many }) => ({
  customer: one(users, {
    fields: [cargoRequests.customerId],
    references: [users.id],
  }),
  images: many(cargoImages),
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  cargoRequest: one(cargoRequests, {
    fields: [bookings.cargoRequestId],
    references: [cargoRequests.id],
  }),
  vehicleRoute: one(vehicleRoutes, {
    fields: [bookings.vehicleRouteId],
    references: [vehicleRoutes.id],
  }),
  vehicle: one(vehicles, {
    fields: [bookings.vehicleId],
    references: [vehicles.id],
  }),
  customer: one(users, {
    fields: [bookings.customerId],
    references: [users.id],
  }),
  negotiations: many(bookingNegotiations),
  shipment: one(shipments, {
    fields: [bookings.id],
    references: [shipments.bookingId],
  }),
  payment: one(payments, {
    fields: [bookings.id],
    references: [payments.bookingId],
  }),
}));

export const shipmentsRelations = relations(shipments, ({ one, many }) => ({
  booking: one(bookings, {
    fields: [shipments.bookingId],
    references: [bookings.id],
  }),
  updates: many(shipmentUpdates),
}));
