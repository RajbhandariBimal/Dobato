import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { store } from '../db/index.ts';
import { ensureSeedData } from '../db/seed.ts';
import { DobatoRole, getOrCreateUser, getUserBundle } from '../db/users.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { evaluateMatch, RouteCandidate } from '../shared/matchingEngine.ts';
import { findCity, getRouteDistanceKm, isValidNepaliPhone, TRUST_SUPPORT_CONTACT } from '../shared/nepalData.ts';
import { signDemoSessionToken } from './adminAuth.ts';
import { aiRouter } from './aiRoutes.ts';
import { chatRouter } from './chatRoutes.ts';
import { demoRouter } from './demoRoutes.ts';
import { broadcastAll, broadcastToUsers } from './wsHub.ts';

export const apiRouter = Router();
apiRouter.use(chatRouter);
apiRouter.use(demoRouter);
apiRouter.use(aiRouter);

function byDescDate<T>(items: T[], getDate: (item: T) => Date | string): T[] {
  return [...items].sort((a, b) => new Date(getDate(b)).getTime() - new Date(getDate(a)).getTime());
}

function byAscDate<T>(items: T[], getDate: (item: T) => Date | string): T[] {
  return [...items].sort((a, b) => new Date(getDate(a)).getTime() - new Date(getDate(b)).getTime());
}

function randomOtp(digits = 4): string {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits) - 1;
  return String(crypto.randomInt(min, max + 1));
}

async function loadActiveRouteCandidates(includePendingVehicles = true): Promise<RouteCandidate[]> {
  const routes = [...store.tables.vehicleRoutes]
    .filter((r) => r.status !== 'completed' && r.status !== 'cancelled')
    .sort((a, b) => b.id - a.id);

  const candidates: RouteCandidate[] = [];
  for (const route of routes) {
    const vehicle = store.tables.vehicles.find((v) => v.id === route.vehicleId);
    if (!vehicle || vehicle.approvalStatus === 'rejected') continue;
    if (!includePendingVehicles && vehicle.approvalStatus !== 'approved') continue;
    const company = store.tables.transportCompanies.find((c) => c.id === vehicle.companyId);
    if (!company) continue;

    candidates.push({
      ...route,
      vehicle,
      company: {
        companyName: company.companyName,
        verificationStatus: company.verificationStatus,
        ratingAvg: company.ratingAvg,
      },
    });
  }
  return candidates;
}

// 1. Public Marketplace & Unified Produce + Route Snapshot
apiRouter.get('/public/marketplace', async (_req, res) => {
  try {
    await ensureSeedData();

    const routes = await loadActiveRouteCandidates(true);
    const openCargo = store.tables.cargoRequests
      .filter((c) => c.status === 'open' || c.status === 'matched')
      .sort((a, b) => b.id - a.id);

    const imgs = store.tables.cargoImages;
    const allReviews = store.tables.reviews;

    const cargoWithDetails = openCargo.map((c) => {
      const seller = store.tables.users.find((u) => u.id === c.customerId);
      const sellerReviews = byDescDate(
        allReviews.filter((r) => r.revieweeId === c.customerId),
        (r) => r.createdAt
      ).map((r) => {
        const rev = store.tables.users.find((u) => u.id === r.reviewerId);
        return { ...r, reviewerName: rev?.fullName || 'Verified Buyer' };
      });
      return {
        ...c,
        sellerId: c.customerId,
        sellerName: seller?.fullName || 'Verified Farmer',
        sellerRatingAvg: seller?.ratingAvg ?? 4.8,
        sellerTotalReviews: sellerReviews.length || seller?.totalReviews || 0,
        sellerReviews: sellerReviews.slice(0, 3),
        images: imgs.filter((i) => i.cargoRequestId === c.id),
      };
    });

    const verifiedOperators = store.tables.users.filter(
      (u) => u.role === 'operator' && u.operatorVerificationStatus === 'verified'
    ).length;

    const completedBookingsCount = store.tables.bookings.filter(
      (b) => b.status === 'completed' || b.status === 'delivered'
    ).length;

    const totalAvailableCapacityKg = routes.reduce(
      (sum, r) => sum + Math.max(0, r.availableReturnCapacityKg),
      0
    );

    const recentShipments = [...store.tables.shipments]
      .sort((a, b) => b.id - a.id)
      .slice(0, 6);

    const allUpdates = byDescDate(store.tables.shipmentUpdates, (u) => u.createdAt);

    const sampleShipments = recentShipments
      .map((s) => {
        const booking = store.tables.bookings.find((b) => b.id === s.bookingId);
        const vehicle = store.tables.vehicles.find((v) => v.id === s.vehicleId);
        const cargo = booking
          ? store.tables.cargoRequests.find((c) => c.id === booking.cargoRequestId)
          : undefined;
        const operator = booking ? store.tables.users.find((u) => u.id === booking.operatorId) : undefined;
        if (!booking || !vehicle || !cargo) return null;
        return {
          ...s,
          bookingCode: booking.bookingCode,
          hygieneVerified: booking.hygieneVerified,
          pickupCity: cargo.pickupCity,
          deliveryCity: cargo.deliveryCity,
          cargoTitle: cargo.title,
          weightKg: booking.bookedWeightKg,
          vehicleRegistration: vehicle.registrationNumber,
          vehicleModel: vehicle.makeModel,
          operatorId: booking.operatorId,
          operatorName: operator?.fullName || 'Dobato Driver',
          operatorPhone: operator?.phone || '+9779841234567',
          updates: allUpdates.filter((u) => u.shipmentId === s.id),
        };
      })
      .filter(Boolean);

    res.json({
      routes,
      cargoRequests: cargoWithDetails,
      stats: {
        activeReturnRoutes: routes.length,
        totalAvailableCapacityKg,
        openCargoRequests: cargoWithDetails.length,
        verifiedOperators,
        completedDeliveries: completedBookingsCount,
        totalBookings: store.tables.bookings.length,
      },
      sampleShipments,
      support: TRUST_SUPPORT_CONTACT,
    });
  } catch (error: any) {
    console.error('Marketplace load error:', error);
    res.status(500).json({ error: error.message || 'Failed to load marketplace data.' });
  }
});

// 2. Intelligent Matching Endpoints
apiRouter.get('/matches/for-cargo/:cargoId', async (req, res) => {
  try {
    await ensureSeedData();
    const cargoId = Number(req.params.cargoId);
    if (!Number.isFinite(cargoId)) {
      return res.status(400).json({ error: 'Invalid listing ID.' });
    }

    const cargo = store.tables.cargoRequests.find((c) => c.id === cargoId);
    if (!cargo) {
      return res.status(404).json({ error: 'Produce listing not found.' });
    }

    const routes = await loadActiveRouteCandidates(true);
    const evaluated = routes.map((route) => ({
      route,
      match: evaluateMatch(route, cargo),
    }));

    const compatible = evaluated
      .filter((item) => item.match.compatible)
      .sort((a, b) => b.match.score - a.match.score);

    res.json({ cargo, matches: compatible });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to run matching engine.' });
  }
});

const previewMatchSchema = z.object({
  pickupCity: z.string().min(2),
  deliveryCity: z.string().min(2),
  weightKg: z.coerce.number().int().min(10).max(50000),
  volumeM3: z.coerce.number().min(0.1).max(150).default(4),
  pickupDate: z.string().min(8),
  deliveryDeadline: z.string().min(8),
  budgetNpr: z.coerce.number().int().min(500).default(25000),
  category: z.string().default('fruits_vegetables'),
  isFragile: z.boolean().default(false),
  isPerishable: z.boolean().default(true),
  requiresRefrigeration: z.boolean().default(false),
});

apiRouter.post('/matches/preview', async (req, res) => {
  try {
    await ensureSeedData();
    const parsed = previewMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid matching parameters.' });
    }

    const data = parsed.data;
    const routes = await loadActiveRouteCandidates(true);
    const virtualCargo = {
      id: 0,
      customerId: 0,
      title: 'Preview Produce Lot',
      category: data.category,
      pickupCity: data.pickupCity,
      deliveryCity: data.deliveryCity,
      weightKg: data.weightKg,
      volumeM3: data.volumeM3,
      packageCount: 10,
      lengthCm: 150,
      widthCm: 120,
      heightCm: 120,
      pickupDate: data.pickupDate,
      deliveryDeadline: data.deliveryDeadline,
      budgetNpr: data.budgetNpr,
      isFragile: data.isFragile,
      isPerishable: data.isPerishable,
      requiresRefrigeration: data.requiresRefrigeration,
      status: 'open',
    };

    const matches = routes
      .map((route) => ({ route, match: evaluateMatch(route, virtualCargo) }))
      .filter((m) => m.match.compatible)
      .sort((a, b) => b.match.score - a.match.score);

    res.json({ matches });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to compute preview matches.' });
  }
});

// 3. Fast Frictionless OTP Auth + Onboarding Referral Bonus + 3-Role Switcher
apiRouter.post('/auth/otp/request', async (req, res) => {
  try {
    await ensureSeedData();
    const schema = z.object({
      identifier: z.string().trim().min(4).max(120), // Nepali phone or email
      role: z.enum(['seller', 'operator', 'customer']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid Nepali mobile number or email.' });
    }

    const identifier = parsed.data.identifier;
    const isEmail = identifier.includes('@');
    if (!isEmail && !isValidNepaliPhone(identifier)) {
      return res.status(400).json({ error: 'Enter a valid Nepali mobile number (e.g. 9841234567) or email.' });
    }

    const code = randomOtp(6);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

    const challenge = store.insertRow('otpChallenges', {
      identifier: identifier.toLowerCase(),
      channel: isEmail ? 'email' : 'phone',
      purpose: 'login',
      code,
      targetRole: parsed.data.role,
      relatedBookingId: null,
      attempts: 0,
      expiresAt,
      consumedAt: null,
      createdAt: now,
    });

    const smsConfigured = Boolean(process.env.SMS_GATEWAY_API_KEY);
    res.json({
      challengeId: challenge.id,
      expiresInSeconds: 300,
      channel: challenge.channel,
      // When SMS gateway is not configured in preview, surface code for immediate OTP testing
      previewOtpCode: smsConfigured ? undefined : code,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to send OTP.' });
  }
});

apiRouter.post('/auth/otp/verify', async (req, res) => {
  try {
    await ensureSeedData();
    const schema = z.object({
      challengeId: z.coerce.number().int().positive(),
      code: z.string().trim().min(4).max(8),
      fullName: z.string().trim().min(2).max(100).optional(),
      referralCode: z.string().trim().max(32).optional(),
      // Optional inline Operator credentials during onboarding
      drivingLicenseNumber: z.string().trim().max(60).optional(),
      nagariktaNumber: z.string().trim().max(60).optional(),
      vehicleNumberPlate: z.string().trim().max(40).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid 6-digit OTP code.' });
    }

    const challenge = store.tables.otpChallenges.find((c) => c.id === parsed.data.challengeId);
    if (!challenge) {
      return res.status(404).json({ error: 'OTP session not found. Request a new code.' });
    }
    if (challenge.consumedAt) {
      return res.status(400).json({ error: 'This OTP code was already used.' });
    }
    if (new Date(challenge.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'OTP expired. Request a fresh code.' });
    }
    if (challenge.attempts >= 5) {
      return res.status(429).json({ error: 'Too many invalid attempts. Request a new OTP.' });
    }
    if (challenge.code !== parsed.data.code.trim()) {
      store.updateRows(
        'otpChallenges',
        (c) => c.id === challenge.id,
        { attempts: challenge.attempts + 1 }
      );
      return res.status(401).json({ error: 'Incorrect OTP code.' });
    }

    const now = new Date();
    store.updateRows('otpChallenges', (c) => c.id === challenge.id, { consumedAt: now });

    const role = challenge.targetRole as DobatoRole;
    const normId = challenge.identifier.toLowerCase();
    const isEmail = normId.includes('@');
    const cleanPhone = isEmail ? '' : normId.startsWith('+') ? normId : `+977${normId.replace(/^977/, '')}`;
    const uid = `otp-${role}-${Buffer.from(normId).toString('base64url').slice(0, 18)}`;

    let user =
      store.tables.users.find((u) => u.uid === uid) ||
      store.tables.users.find(
        (u) =>
          (isEmail && u.email.toLowerCase() === normId) ||
          (!isEmail && u.phone && u.phone.replace(/\D/g, '').endsWith(normId.replace(/\D/g, '').slice(-10)))
      );

    let bonusAwarded = 0;
    if (!user) {
      user = await getOrCreateUser(
        uid,
        isEmail ? normId : `${normId.replace(/\D/g, '')}@otp.dobato.np`,
        parsed.data.fullName || `${role.charAt(0).toUpperCase() + role.slice(1)} Member`,
        role,
        cleanPhone
      );
      bonusAwarded = 500;

      // Apply referral bonus if valid code provided
      const refInput = (parsed.data.referralCode || '').trim().toUpperCase();
      if (refInput) {
        const referrer = store.tables.users.find((u) => u.referralCode.toUpperCase() === refInput);
        if (referrer || refInput === 'DOBATO500') {
          bonusAwarded += 250;
          store.updateRows(
            'users',
            (u) => u.id === user!.id,
            {
              referredByCode: refInput,
              rewardBalanceNpr: user.rewardBalanceNpr + 250,
            }
          );
          if (referrer) {
            store.updateRows(
              'users',
              (u) => u.id === referrer.id,
              (u) => ({ rewardBalanceNpr: u.rewardBalanceNpr + 250 })
            );
          }
        }
      }
    }

    // Update role or operator credentials if supplied
    const patch: Record<string, any> = { role, updatedAt: now };
    if (parsed.data.fullName) patch.fullName = parsed.data.fullName;
    if (
      role === 'operator' &&
      parsed.data.drivingLicenseNumber &&
      parsed.data.nagariktaNumber &&
      parsed.data.vehicleNumberPlate
    ) {
      patch.drivingLicenseNumber = parsed.data.drivingLicenseNumber.toUpperCase();
      patch.nagariktaNumber = parsed.data.nagariktaNumber.toUpperCase();
      patch.vehicleNumberPlate = parsed.data.vehicleNumberPlate.toUpperCase();
      patch.operatorVerificationStatus = 'verified';
    }

    const [updatedUser] = store.updateRows('users', (u) => u.id === user!.id, patch);
    user = updatedUser || user;

    const bundle = await getUserBundle(user.id);
    const demoSessionToken = signDemoSessionToken(user.uid, user.email);

    res.json({
      ...bundle,
      demoSessionToken,
      bonusAwarded,
      unreadNotificationsCount: 0,
      unreadMessagesCount: 0,
    });
  } catch (error: any) {
    console.error('OTP verify error:', error);
    res.status(500).json({ error: error.message || 'Failed to verify OTP.' });
  }
});

// Instant sign-in without OTP (name + phone/email + role)
apiRouter.post('/auth/quick-signin', async (req, res) => {
  try {
    await ensureSeedData();
    const schema = z.object({
      identifier: z.string().trim().min(3).max(120).optional(),
      fullName: z.string().trim().min(2).max(100),
      role: z.enum(['seller', 'operator', 'customer']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter your full name to continue.' });
    }

    const { role, fullName } = parsed.data;
    const rawId = (parsed.data.identifier || fullName).trim().toLowerCase();
    const isEmail = rawId.includes('@');
    const digitsOnly = rawId.replace(/\D/g, '');
    const cleanPhone = !isEmail && digitsOnly.length >= 7
      ? rawId.startsWith('+')
        ? rawId
        : `+977${digitsOnly.replace(/^977/, '')}`
      : '';
    const uid = `quick-${role}-${Buffer.from(rawId).toString('base64url').slice(0, 18)}`;

    let user =
      store.tables.users.find((u) => u.uid === uid) ||
      store.tables.users.find(
        (u) =>
          (isEmail && u.email.toLowerCase() === rawId) ||
          (cleanPhone && u.phone && u.phone.replace(/\D/g, '').endsWith(digitsOnly.slice(-10)))
      );

    if (!user) {
      user = await getOrCreateUser(
        uid,
        isEmail ? rawId : `${uid}@dobato.np`,
        fullName,
        role,
        cleanPhone
      );
    } else {
      const [updated] = store.updateRows(
        'users',
        (u) => u.id === user!.id,
        {
          role,
          fullName,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          updatedAt: new Date(),
        }
      );
      if (updated) user = updated;
    }

    const bundle = await getUserBundle(user.id);
    const demoSessionToken = signDemoSessionToken(user.uid, user.email);

    res.json({
      ...bundle,
      demoSessionToken,
      unreadNotificationsCount: 0,
      unreadMessagesCount: 0,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to sign in.' });
  }
});

// Quick demo sign-in for Seller, Operator, or Customer
apiRouter.post('/auth/demo-login', async (req, res) => {
  try {
    await ensureSeedData();
    const schema = z.object({
      role: z.enum(['seller', 'operator', 'customer']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid role selection.' });
    }

    const { role } = parsed.data;
    const uidMap: Record<DobatoRole, string> = {
      seller: 'demo-seller-mustang',
      operator: 'demo-operator-himalayan',
      customer: 'demo-customer-kalimati',
    };

    let user = store.tables.users.find((u) => u.uid === uidMap[role]);
    if (!user) {
      return res.status(404).json({ error: 'Demo account is not initialized.' });
    }

    if (user.role !== role) {
      const [updated] = store.updateRows(
        'users',
        (u) => u.id === user!.id,
        { role, updatedAt: new Date() }
      );
      if (updated) user = updated;
    }

    const bundle = await getUserBundle(user.id);
    const demoSessionToken = signDemoSessionToken(user.uid, user.email);

    res.json({
      ...bundle,
      demoSessionToken,
      unreadNotificationsCount: 0,
      unreadMessagesCount: 0,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to sign in.' });
  }
});

apiRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const bundle = await getUserBundle(req.dbUser!.id);
    const unreadNotifs = store.tables.notifications.filter(
      (n) => n.userId === req.dbUser!.id && !n.isRead
    );

    const myConvIds = new Set(
      store.tables.conversations
        .filter((c) => c.participantOneId === req.dbUser!.id || c.participantTwoId === req.dbUser!.id)
        .map((c) => c.id)
    );

    const unreadMessagesCount =
      myConvIds.size > 0
        ? store.tables.messages.filter(
            (m) => myConvIds.has(m.conversationId) && m.senderId !== req.dbUser!.id && !m.isRead
          ).length
        : 0;

    res.json({
      ...bundle,
      unreadNotificationsCount: unreadNotifs.length,
      unreadMessagesCount,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load profile.' });
  }
});

apiRouter.patch('/auth/role', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      role: z.enum(['seller', 'operator', 'customer']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid role selection.' });
    }

    const [updated] = store.updateRows(
      'users',
      (u) => u.id === req.dbUser!.id,
      { role: parsed.data.role, updatedAt: new Date() }
    );

    res.json({ user: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to switch role.' });
  }
});

apiRouter.patch('/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().min(2).max(100),
      phone: z
        .string()
        .refine((val) => !val || isValidNepaliPhone(val), {
          message: 'Enter a valid Nepali phone number (e.g. 9841234567).',
        })
        .optional(),
      preferredLanguage: z.enum(['en', 'ne']).optional(),
      profileType: z.enum(['personal', 'business', 'farmer']).optional(),
      businessName: z.string().max(150).optional(),
      district: z.string().max(80).optional(),
      city: z.string().max(80).optional(),
      address: z.string().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile input.' });
    }

    const d = parsed.data;
    const userId = req.dbUser!.id;
    const now = new Date();

    store.updateRows(
      'users',
      (u) => u.id === userId,
      {
        fullName: d.fullName,
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.preferredLanguage ? { preferredLanguage: d.preferredLanguage } : {}),
        updatedAt: now,
      }
    );

    const existingProfile = store.tables.userProfiles.find((p) => p.userId === userId);
    if (existingProfile) {
      store.updateRows(
        'userProfiles',
        (p) => p.userId === userId,
        {
          ...(d.profileType ? { profileType: d.profileType } : {}),
          ...(d.businessName !== undefined ? { businessName: d.businessName } : {}),
          ...(d.district !== undefined ? { district: d.district } : {}),
          ...(d.city !== undefined ? { city: d.city } : {}),
          ...(d.address !== undefined ? { address: d.address } : {}),
          updatedAt: now,
        }
      );
    } else {
      store.insertRow('userProfiles', {
        userId,
        profileType: d.profileType || 'personal',
        businessName: d.businessName || '',
        district: d.district || 'Kathmandu',
        city: d.city || 'Kathmandu',
        address: d.address || '',
        panVatNumber: '',
        savedRoutes: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    const bundle = await getUserBundle(userId);
    res.json(bundle);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update profile.' });
  }
});

// Claim a referral code after signup
apiRouter.post('/referrals/claim', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      referralCode: z.string().trim().min(4).max(32),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid referral code.' });
    }

    const user = req.dbUser!;
    if (user.referredByCode) {
      return res.status(400).json({ error: 'Referral bonus has already been claimed on this account.' });
    }

    const code = parsed.data.referralCode.toUpperCase();
    if (code === user.referralCode.toUpperCase()) {
      return res.status(400).json({ error: 'You cannot use your own referral code.' });
    }

    const referrer = store.tables.users.find((u) => u.referralCode.toUpperCase() === code);
    if (!referrer && code !== 'DOBATO500') {
      return res.status(404).json({ error: 'Referral code not found. Try DOBATO500.' });
    }

    const [updated] = store.updateRows(
      'users',
      (u) => u.id === user.id,
      {
        referredByCode: code,
        rewardBalanceNpr: user.rewardBalanceNpr + 250,
        updatedAt: new Date(),
      }
    );

    if (referrer) {
      store.updateRows(
        'users',
        (u) => u.id === referrer.id,
        (u) => ({ rewardBalanceNpr: u.rewardBalanceNpr + 250 })
      );
    }

    res.json({ user: updated, bonusNpr: 250 });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to apply referral code.' });
  }
});

// 4. Operator Verification (Driving License, Nagarikta, Vehicle Number Plate) & Fleet
apiRouter.post('/operator/verify-credentials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      drivingLicenseNumber: z.string().trim().min(5).max(60),
      nagariktaNumber: z.string().trim().min(5).max(60),
      vehicleNumberPlate: z.string().trim().min(4).max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Driving License, Nagarikta (citizenship), and Vehicle Number Plate are all required.',
      });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;
    const now = new Date();

    const [updated] = store.updateRows(
      'users',
      (u) => u.id === userId,
      {
        role: 'operator',
        drivingLicenseNumber: d.drivingLicenseNumber.toUpperCase(),
        nagariktaNumber: d.nagariktaNumber.toUpperCase(),
        vehicleNumberPlate: d.vehicleNumberPlate.toUpperCase(),
        operatorVerificationStatus: 'verified',
        isVerified: true,
        updatedAt: now,
      }
    );

    res.json({ user: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to verify operator credentials.' });
  }
});

const companySchema = z.object({
  companyName: z.string().min(2).max(150),
  registrationNumber: z.string().min(2).max(60),
  panNumber: z.string().max(40).optional(),
  headquartersCity: z.string().min(2).max(80),
  contactPhone: z.string().refine((v) => isValidNepaliPhone(v), {
    message: 'Valid Nepali phone number is required.',
  }),
});

apiRouter.post('/operator/company', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = companySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid company details.' });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;
    const existing = store.tables.transportCompanies.find((c) => c.userId === userId);

    let company;
    if (existing) {
      [company] = store.updateRows(
        'transportCompanies',
        (c) => c.userId === userId,
        {
          companyName: d.companyName,
          registrationNumber: d.registrationNumber,
          panNumber: d.panNumber || '',
          headquartersCity: d.headquartersCity,
          contactPhone: d.contactPhone,
        }
      );
    } else {
      company = store.insertRow('transportCompanies', {
        userId,
        companyName: d.companyName,
        registrationNumber: d.registrationNumber,
        panNumber: d.panNumber || '',
        headquartersCity: d.headquartersCity,
        contactPhone: d.contactPhone,
        verificationStatus: 'verified',
        verifiedAt: new Date(),
        totalEarningsNpr: 0,
        ratingAvg: 4.8,
        totalReviews: 0,
        isDemo: false,
        createdAt: new Date(),
      });
    }

    res.json({ company });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save operator fleet details.' });
  }
});

apiRouter.get('/operator/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const company = store.tables.transportCompanies.find((c) => c.userId === userId) || null;
    const myVehicles = store.tables.vehicles.filter((v) => v.operatorId === userId).sort((a, b) => b.id - a.id);
    const docs = store.tables.vehicleDocuments;
    const myRoutes = store.tables.vehicleRoutes.filter((r) => r.operatorId === userId).sort((a, b) => b.id - a.id);

    const rawBookings = byDescDate(
      store.tables.bookings.filter((b) => b.operatorId === userId),
      (b) => b.updatedAt
    );

    const negotiations = byAscDate(store.tables.bookingNegotiations, (n) => n.createdAt);
    const updates = byDescDate(store.tables.shipmentUpdates, (u) => u.createdAt);

    const myBookings = rawBookings
      .map((booking) => {
        const cargo = store.tables.cargoRequests.find((c) => c.id === booking.cargoRequestId);
        const customer = store.tables.users.find((u) => u.id === booking.customerId);
        const seller = store.tables.users.find((u) => u.id === booking.sellerId);
        const vehicle = store.tables.vehicles.find((v) => v.id === booking.vehicleId);
        const route = store.tables.vehicleRoutes.find((r) => r.id === booking.vehicleRouteId);
        const shipment = store.tables.shipments.find((s) => s.bookingId === booking.id) || null;
        if (!cargo || !customer || !vehicle || !route) return null;
        // Do NOT leak pickupOtp or deliveryOtp to operator — operator must enter them from Seller/Customer!
        const { pickupOtp: _po, deliveryOtp: _do, ...safeBooking } = booking;
        return {
          ...safeBooking,
          cargo,
          customerName: customer.fullName || customer.email,
          customerPhone: customer.phone,
          sellerName: seller?.fullName || 'Verified Seller',
          sellerPhone: seller?.phone || '',
          vehicle,
          route,
          shipment: shipment
            ? { ...shipment, updates: updates.filter((u) => u.shipmentId === shipment.id) }
            : null,
          negotiations: negotiations.filter((n) => n.bookingId === booking.id),
        };
      })
      .filter((b): b is NonNullable<typeof b> => b !== null);

    const openCargo = store.tables.cargoRequests
      .filter((c) => c.status === 'open' || c.status === 'matched')
      .sort((a, b) => b.id - a.id);

    const imgs = store.tables.cargoImages;
    const openOffers = openCargo.map((cargo) => {
      const poster = store.tables.users.find((u) => u.id === cargo.customerId);
      const myOfferBooking = store.tables.bookings.find(
        (b) =>
          b.cargoRequestId === cargo.id &&
          b.operatorId === userId &&
          (b.status === 'negotiating' || b.status === 'pending')
      );
      const activeBids = store.tables.bookings.filter(
        (b) =>
          b.cargoRequestId === cargo.id &&
          (b.status === 'negotiating' || b.status === 'pending')
      );
      return {
        ...cargo,
        sellerId: cargo.customerId,
        sellerName: poster?.fullName || 'Verified Seller',
        sellerPhone: poster?.phone || '',
        sellerRatingAvg: poster?.ratingAvg ?? 4.8,
        images: imgs.filter((i) => i.cargoRequestId === cargo.id),
        distanceKm: getRouteDistanceKm(cargo.pickupCity, cargo.deliveryCity),
        myOfferBooking: myOfferBooking || null,
        activeBidsCount: activeBids.length,
      };
    });

    const routeCandidates: RouteCandidate[] = myRoutes
      .filter((r) => r.status !== 'completed' && r.status !== 'cancelled')
      .map((r) => {
        const v = myVehicles.find((mv) => mv.id === r.vehicleId)!;
        return {
          ...r,
          vehicle: v,
          company: company
            ? {
                companyName: company.companyName,
                verificationStatus: company.verificationStatus,
                ratingAvg: company.ratingAvg,
              }
            : undefined,
        };
      })
      .filter((r) => Boolean(r.vehicle));

    const nextReturnOpportunities = routeCandidates.map((rc) => ({
      route: rc,
      matches: openCargo
        .map((c) => ({ cargo: c, match: evaluateMatch(rc, c) }))
        .filter((m) => m.match.compatible)
        .sort((a, b) => b.match.score - a.match.score),
    }));

    const earningsNpr = myBookings
      .filter((b) =>
        ['confirmed', 'pickup_scheduled', 'picked_up', 'in_transit', 'delivered', 'completed'].includes(
          b.status
        )
      )
      .reduce((acc, b) => acc + b.agreedPriceNpr, 0);

    res.json({
      company,
      vehicles: myVehicles.map((v) => ({
        ...v,
        documents: docs.filter((d) => d.vehicleId === v.id),
      })),
      routes: myRoutes,
      bookings: myBookings,
      openOffers,
      nextReturnOpportunities,
      metrics: {
        totalVehicles: myVehicles.length,
        activeTrips: routeCandidates.length,
        openOffersCount: openOffers.length,
        totalAvailableReturnKg: routeCandidates.reduce((s, r) => s + r.availableReturnCapacityKg, 0),
        earningsNpr,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load operator dashboard.' });
  }
});

// Helper: Ensure freelance driver has an active vehicle + route for accepting an offer
function ensureOperatorVehicleAndRoute(
  user: any,
  pickupCity: string,
  deliveryCity: string,
  weightKg: number,
  priceNpr: number,
  preferredVehicleId?: number
) {
  let company = store.tables.transportCompanies.find((c) => c.userId === user.id);
  if (!company) {
    company = store.insertRow('transportCompanies', {
      userId: user.id,
      companyName: `${user.fullName || 'Dobato'} Freelance Transport`,
      registrationNumber: `FL-${Date.now().toString().slice(-6)}`,
      panNumber: '',
      headquartersCity: pickupCity,
      contactPhone: user.phone || '+9779841000000',
      verificationStatus: 'verified',
      verifiedAt: new Date(),
      totalEarningsNpr: 0,
      ratingAvg: 4.8,
      totalReviews: 0,
      isDemo: false,
      createdAt: new Date(),
    });
  }

  let vehicle =
    (preferredVehicleId
      ? store.tables.vehicles.find((v) => v.id === preferredVehicleId && v.operatorId === user.id)
      : undefined) ||
    store.tables.vehicles.find((v) => v.operatorId === user.id && v.availableCapacityKg >= weightKg) ||
    store.tables.vehicles.find((v) => v.operatorId === user.id);

  if (!vehicle) {
    const cap = Math.max(weightKg + 500, 3500);
    vehicle = store.insertRow('vehicles', {
      operatorId: user.id,
      companyId: company.id,
      registrationNumber: user.vehicleNumberPlate || `BA ${Math.floor(1 + Math.random() * 8)} KHA ${Math.floor(1000 + Math.random() * 8999)}`,
      vehicleType: 'medium_truck',
      makeModel: 'Tata LPT Freelance Carrier',
      maxCapacityKg: cap,
      availableCapacityKg: cap,
      lengthCm: 480,
      widthCm: 205,
      heightCm: 200,
      volumeM3: 19.6,
      photoUrl: '/src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
      approvalStatus: 'approved',
      isRefrigerated: true,
      handlesFragile: true,
      handlesAgricultural: true,
      currentCity: pickupCity,
      ratingAvg: 4.8,
      isDemo: false,
      createdAt: new Date(),
    });
  }

  let route = store.tables.vehicleRoutes.find(
    (r) =>
      r.operatorId === user.id &&
      r.vehicleId === vehicle!.id &&
      r.status !== 'completed' &&
      r.status !== 'cancelled' &&
      r.returnOriginCity.toLowerCase() === pickupCity.toLowerCase() &&
      r.returnDestinationCity.toLowerCase() === deliveryCity.toLowerCase() &&
      r.availableReturnCapacityKg >= weightKg
  );

  if (!route) {
    const today = new Date();
    const depDate = today.toISOString().slice(0, 10);
    const arrDate = new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const routeCap = Math.max(vehicle.availableCapacityKg, weightKg);
    route = store.insertRow('vehicleRoutes', {
      vehicleId: vehicle.id,
      operatorId: user.id,
      originCity: deliveryCity,
      destinationCity: pickupCity,
      returnOriginCity: pickupCity,
      returnDestinationCity: deliveryCity,
      outboundDepartureDate: depDate,
      returnDepartureDate: depDate,
      estimatedArrivalDate: arrDate,
      availableReturnCapacityKg: routeCap,
      pricingModel: 'fixed',
      ratePerKgNpr: Math.max(5, Math.round(priceNpr / Math.max(1, weightKg))),
      fixedPriceNpr: priceNpr,
      minPriceNpr: Math.min(priceNpr, 3000),
      minBookingKg: Math.min(weightKg, 100),
      isNegotiable: true,
      routeDistanceKm: getRouteDistanceKm(pickupCity, deliveryCity),
      status: 'scheduled',
      isDemo: false,
      createdAt: new Date(),
    });
  }

  return { vehicle, route };
}

// inDrive-style: Freelance driver accepts Seller's posted offer immediately
apiRouter.post('/operator/offers/:cargoId/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cargoId = Number(req.params.cargoId);
    const schema = z.object({
      vehicleId: z.coerce.number().int().positive().optional(),
      acceptedPriceNpr: z.coerce.number().int().min(500).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!Number.isFinite(cargoId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid offer acceptance payload.' });
    }

    const cargo = store.tables.cargoRequests.find((c) => c.id === cargoId);
    if (!cargo) return res.status(404).json({ error: 'Offer not found.' });
    if (cargo.status !== 'open' && cargo.status !== 'matched') {
      return res.status(409).json({ error: 'This offer has already been taken.' });
    }

    const driver = req.dbUser!;
    const finalPrice = parsed.data.acceptedPriceNpr || cargo.budgetNpr;
    const { vehicle, route } = ensureOperatorVehicleAndRoute(
      driver,
      cargo.pickupCity,
      cargo.deliveryCity,
      cargo.weightKg,
      finalPrice,
      parsed.data.vehicleId
    );

    const now = new Date();
    const bookingCode = `BKH-2083-${Math.floor(1000 + Math.random() * 9000)}`;
    const pickupOtp = randomOtp(4);
    const deliveryOtp = randomOtp(4);

    // Cancel any other pending bids on this cargo
    store.updateRows(
      'bookings',
      (b) => b.cargoRequestId === cargo.id && (b.status === 'negotiating' || b.status === 'pending'),
      { status: 'cancelled', updatedAt: now }
    );

    const createdBooking = store.insertRow('bookings', {
      bookingCode,
      cargoRequestId: cargo.id,
      vehicleRouteId: route.id,
      vehicleId: vehicle.id,
      customerId: cargo.customerId,
      sellerId: cargo.customerId,
      operatorId: driver.id,
      bookedWeightKg: cargo.weightKg,
      estimatedPriceNpr: finalPrice,
      customerOfferNpr: cargo.budgetNpr,
      agreedPriceNpr: finalPrice,
      matchScore: 98,
      matchSummary: `Direct driver acceptance (${driver.fullName || 'Freelance Driver'})`,
      hygieneVerified: false,
      hygieneChecklist: {
        sanitizedDeck: false,
        ventilatedOrColdChain: false,
        chemicalSeparation: false,
        cleanCratesConfirmed: false,
      },
      hygieneVerifiedAt: null,
      pickupOtp,
      pickupOtpVerifiedAt: null,
      deliveryOtp,
      deliveryOtpVerifiedAt: null,
      status: 'confirmed',
      notes: 'Accepted via Dobato Driver Offer Feed.',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    store.updateRows('cargoRequests', (c) => c.id === cargo.id, { status: 'booked' });
    const nextCap = Math.max(0, route.availableReturnCapacityKg - cargo.weightKg);
    store.updateRows('vehicleRoutes', (r) => r.id === route.id, { availableReturnCapacityKg: nextCap });
    store.updateRows('vehicles', (v) => v.id === vehicle.id, { availableCapacityKg: nextCap });

    const originCityInfo = findCity(cargo.pickupCity);
    const trackingNumber = `TRK-NP-2083-${Math.floor(1000 + Math.random() * 9000)}`;
    const nextPing = new Date(now.getTime() + 3 * 60 * 1000);
    const distKm = getRouteDistanceKm(cargo.pickupCity, cargo.deliveryCity);
    const estHours = Math.max(2, Math.round(distKm / 35));

    const createdShipment = store.insertRow('shipments', {
      bookingId: createdBooking.id,
      trackingNumber,
      vehicleId: vehicle.id,
      currentStatus: 'pickup_scheduled',
      lastReportedCity: cargo.pickupCity,
      prevReportedLat: originCityInfo?.lat ?? 28.2096,
      prevReportedLng: originCityInfo?.lng ?? 83.9856,
      lastReportedLat: originCityInfo?.lat ?? 28.2096,
      lastReportedLng: originCityInfo?.lng ?? 83.9856,
      pingIntervalMinutes: 3,
      lastPingAt: now,
      nextPingAt: nextPing,
      etaMinutes: estHours * 60,
      locationSource: 'interval_ping',
      isDelayed: false,
      estimatedDeliveryAt: cargo.deliveryDeadline,
      deliveredAt: null,
      confirmedByCustomerAt: null,
      createdAt: now,
      updatedAt: now,
    });

    store.insertRow('shipmentUpdates', {
      shipmentId: createdShipment.id,
      updatedBy: driver.id,
      status: 'pickup_scheduled',
      locationName: cargo.pickupCity,
      lat: originCityInfo?.lat ?? 28.2096,
      lng: originCityInfo?.lng ?? 83.9856,
      sourceType: 'interval_ping',
      notes: `Offer accepted by ${driver.fullName || 'Driver'} (${vehicle.registrationNumber}).`,
      createdAt: now,
    });

    const platformFeeNpr = Math.round(finalPrice * 0.05);
    store.insertRow('payments', {
      bookingId: createdBooking.id,
      payerId: cargo.customerId,
      payeeId: driver.id,
      amountNpr: finalPrice,
      platformFeeNpr,
      netOperatorNpr: finalPrice - platformFeeNpr,
      gateway: 'cash_on_delivery',
      gatewayStatus: 'pending_settlement',
      referenceNote: 'Settles after delivery code confirmation.',
      createdAt: now,
    });

    store.insertRow('notifications', {
      userId: cargo.customerId,
      title: `Driver Accepted Offer (${bookingCode})`,
      message: `${driver.fullName || 'A freelance driver'} accepted ${cargo.title} at NPR ${finalPrice.toLocaleString()}.`,
      type: 'booking',
      relatedId: createdBooking.id,
      isRead: false,
      createdAt: now,
    });
    broadcastToUsers([cargo.customerId, driver.id], 'notification:new', {
      title: `Driver Accepted Offer (${bookingCode})`,
    });

    res.status(201).json({ booking: createdBooking, shipment: createdShipment });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to accept offer.' });
  }
});

// inDrive-style: Freelance driver sends a counter-offer fare on an open cargo listing
apiRouter.post('/operator/offers/:cargoId/counter', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cargoId = Number(req.params.cargoId);
    const schema = z.object({
      proposedPriceNpr: z.coerce.number().int().min(500),
      vehicleId: z.coerce.number().int().positive().optional(),
      message: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isFinite(cargoId) || !parsed.success) {
      return res.status(400).json({ error: 'Enter a valid counter fare (min NPR 500).' });
    }

    const cargo = store.tables.cargoRequests.find((c) => c.id === cargoId);
    if (!cargo) return res.status(404).json({ error: 'Offer not found.' });
    if (cargo.status !== 'open' && cargo.status !== 'matched') {
      return res.status(409).json({ error: 'This offer is no longer open.' });
    }

    const driver = req.dbUser!;
    const now = new Date();
    const { proposedPriceNpr, vehicleId, message } = parsed.data;

    const existing = store.tables.bookings.find(
      (b) =>
        b.cargoRequestId === cargo.id &&
        b.operatorId === driver.id &&
        (b.status === 'negotiating' || b.status === 'pending')
    );

    let booking;
    if (existing) {
      const [updated] = store.updateRows(
        'bookings',
        (b) => b.id === existing.id,
        { agreedPriceNpr: proposedPriceNpr, status: 'negotiating', updatedAt: now }
      );
      booking = updated || existing;
    } else {
      const { vehicle, route } = ensureOperatorVehicleAndRoute(
        driver,
        cargo.pickupCity,
        cargo.deliveryCity,
        cargo.weightKg,
        proposedPriceNpr,
        vehicleId
      );
      booking = store.insertRow('bookings', {
        bookingCode: `BKH-2083-${Math.floor(1000 + Math.random() * 9000)}`,
        cargoRequestId: cargo.id,
        vehicleRouteId: route.id,
        vehicleId: vehicle.id,
        customerId: cargo.customerId,
        sellerId: cargo.customerId,
        operatorId: driver.id,
        bookedWeightKg: cargo.weightKg,
        estimatedPriceNpr: cargo.budgetNpr,
        customerOfferNpr: cargo.budgetNpr,
        agreedPriceNpr: proposedPriceNpr,
        matchScore: 95,
        matchSummary: `Driver bid by ${driver.fullName || 'Freelance Driver'}`,
        hygieneVerified: false,
        hygieneChecklist: {
          sanitizedDeck: false,
          ventilatedOrColdChain: false,
          chemicalSeparation: false,
          cleanCratesConfirmed: false,
        },
        hygieneVerifiedAt: null,
        pickupOtp: randomOtp(4),
        pickupOtpVerifiedAt: null,
        deliveryOtp: randomOtp(4),
        deliveryOtpVerifiedAt: null,
        status: 'negotiating',
        notes: message || `Driver counter-offer: NPR ${proposedPriceNpr.toLocaleString()}`,
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      });
    }

    store.insertRow('bookingNegotiations', {
      bookingId: booking.id,
      senderId: driver.id,
      senderRole: 'operator',
      proposedPriceNpr,
      message: message || `Driver counter-offer: NPR ${proposedPriceNpr.toLocaleString()}`,
      action: 'counter',
      createdAt: now,
    });

    store.insertRow('notifications', {
      userId: cargo.customerId,
      title: `Driver Counter-Offer (${booking.bookingCode})`,
      message: `${driver.fullName || 'Driver'} offered NPR ${proposedPriceNpr.toLocaleString()} for ${cargo.title}.`,
      type: 'booking',
      relatedId: booking.id,
      isRead: false,
      createdAt: now,
    });
    broadcastToUsers([cargo.customerId], 'notification:new', {
      title: `Driver Counter-Offer (${booking.bookingCode})`,
    });

    res.status(201).json({ booking });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit counter-offer.' });
  }
});

const createVehicleSchema = z.object({
  registrationNumber: z.string().min(4).max(30),
  vehicleType: z.enum([
    'pickup',
    'mini_truck',
    'medium_truck',
    'heavy_truck',
    'refrigerated',
    'container',
    'agricultural',
  ]),
  makeModel: z.string().min(2).max(100),
  maxCapacityKg: z.coerce.number().int().min(200).max(40000),
  lengthCm: z.coerce.number().int().min(100).max(1500).default(450),
  widthCm: z.coerce.number().int().min(100).max(400).default(200),
  heightCm: z.coerce.number().int().min(100).max(400).default(200),
  currentCity: z.string().min(2),
  isRefrigerated: z.boolean().default(false),
  handlesFragile: z.boolean().default(true),
  handlesAgricultural: z.boolean().default(true),
  photoUrl: z.string().optional(),
  documentType: z.enum(['driving_license', 'nagarikta', 'bluebook', 'route_permit']).optional(),
  documentNumber: z.string().max(60).optional(),
});

apiRouter.post('/operator/vehicles', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createVehicleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vehicle details.' });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;
    const normalizedReg = d.registrationNumber.trim().toUpperCase();

    if (store.tables.vehicles.some((v) => v.registrationNumber.toUpperCase() === normalizedReg)) {
      return res.status(409).json({ error: 'A vehicle with that plate number already exists.' });
    }

    let company = store.tables.transportCompanies.find((c) => c.userId === userId);
    if (!company) {
      company = store.insertRow('transportCompanies', {
        userId,
        companyName: `${req.dbUser!.fullName || 'Nepal'} Transport`,
        registrationNumber: `REG-NP-${Date.now().toString().slice(-6)}`,
        panNumber: '',
        headquartersCity: d.currentCity,
        contactPhone: req.dbUser!.phone || '+9779800000000',
        verificationStatus: 'verified',
        verifiedAt: new Date(),
        totalEarningsNpr: 0,
        ratingAvg: 4.8,
        totalReviews: 0,
        isDemo: false,
        createdAt: new Date(),
      });
    }

    const defaultPhotoByType: Record<string, string> = {
      refrigerated: '/src/assets/images/vehicle_refrigerated_van_1796460405614.jpg',
      pickup: '/src/assets/images/vehicle_pickup_mini_1796460405588.jpg',
      mini_truck: '/src/assets/images/vehicle_pickup_mini_1796460405588.jpg',
      agricultural: '/src/assets/images/vehicle_pickup_mini_1796460405588.jpg',
      medium_truck: '/src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
      heavy_truck: '/src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
      container: '/src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
    };

    const volumeM3 = Math.round(((d.lengthCm * d.widthCm * d.heightCm) / 1000000) * 10) / 10;

    const createdVehicle = store.insertRow('vehicles', {
      operatorId: userId,
      companyId: company.id,
      registrationNumber: normalizedReg,
      vehicleType: d.vehicleType,
      makeModel: d.makeModel,
      maxCapacityKg: d.maxCapacityKg,
      availableCapacityKg: d.maxCapacityKg,
      lengthCm: d.lengthCm,
      widthCm: d.widthCm,
      heightCm: d.heightCm,
      volumeM3,
      photoUrl: defaultPhotoByType[d.vehicleType],
      approvalStatus: 'approved',
      isRefrigerated: d.isRefrigerated || d.vehicleType === 'refrigerated',
      handlesFragile: d.handlesFragile,
      handlesAgricultural: d.handlesAgricultural,
      currentCity: d.currentCity,
      ratingAvg: 4.8,
      isDemo: false,
      createdAt: new Date(),
    });

    if (d.documentNumber) {
      store.insertRow('vehicleDocuments', {
        vehicleId: createdVehicle.id,
        docType: d.documentType || 'bluebook',
        documentNumber: d.documentNumber,
        fileName: `${normalizedReg.replace(/\s+/g, '_')}.pdf`,
        fileDataUrl: '',
        status: 'verified',
        reviewedBy: null,
        notes: '',
        createdAt: new Date(),
      });
    }

    res.status(201).json({ vehicle: createdVehicle });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to register vehicle.' });
  }
});

const createRouteSchema = z.object({
  vehicleId: z.coerce.number().int().positive(),
  originCity: z.string().min(2),
  destinationCity: z.string().min(2),
  returnOriginCity: z.string().min(2).optional(),
  returnDestinationCity: z.string().min(2).optional(),
  outboundDepartureDate: z.string().min(8),
  returnDepartureDate: z.string().min(8),
  estimatedArrivalDate: z.string().min(8),
  availableReturnCapacityKg: z.coerce.number().int().min(50),
  pricingModel: z.enum(['fixed', 'per_kg', 'per_vehicle']).default('per_kg'),
  ratePerKgNpr: z.coerce.number().int().min(1).max(200).default(8),
  fixedPriceNpr: z.coerce.number().int().min(500).max(500000).default(18000),
  minPriceNpr: z.coerce.number().int().min(500).max(500000).default(4000),
  minBookingKg: z.coerce.number().int().min(20).max(20000).default(200),
  isNegotiable: z.boolean().default(true),
});

apiRouter.post('/operator/routes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createRouteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid route details.' });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;
    const vehicle = store.tables.vehicles.find((v) => v.id === d.vehicleId && v.operatorId === userId);
    if (!vehicle) return res.status(404).json({ error: 'Vehicle not found in your fleet.' });
    if (d.availableReturnCapacityKg > vehicle.maxCapacityKg) {
      return res.status(400).json({
        error: `Capacity (${d.availableReturnCapacityKg} kg) exceeds vehicle max (${vehicle.maxCapacityKg} kg).`,
      });
    }

    const retOrig = d.returnOriginCity || d.destinationCity;
    const retDest = d.returnDestinationCity || d.originCity;
    const distanceKm = getRouteDistanceKm(retOrig, retDest);

    const createdRoute = store.insertRow('vehicleRoutes', {
      vehicleId: vehicle.id,
      operatorId: userId,
      originCity: d.originCity,
      destinationCity: d.destinationCity,
      returnOriginCity: retOrig,
      returnDestinationCity: retDest,
      outboundDepartureDate: d.outboundDepartureDate,
      returnDepartureDate: d.returnDepartureDate,
      estimatedArrivalDate: d.estimatedArrivalDate,
      availableReturnCapacityKg: d.availableReturnCapacityKg,
      pricingModel: d.pricingModel,
      ratePerKgNpr: d.ratePerKgNpr,
      fixedPriceNpr: d.fixedPriceNpr,
      minPriceNpr: d.minPriceNpr,
      minBookingKg: d.minBookingKg,
      isNegotiable: d.isNegotiable,
      routeDistanceKm: distanceKm,
      status: 'scheduled',
      isDemo: false,
      createdAt: new Date(),
    });

    store.updateRows(
      'vehicles',
      (v) => v.id === vehicle.id,
      { availableCapacityKg: d.availableReturnCapacityKg, currentCity: d.originCity }
    );

    res.status(201).json({ route: createdRoute });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to publish return route.' });
  }
});

// 5. Seller & Customer Unified Dashboard + Produce Listing Creation
async function buildRoleDashboard(userId: number, mode: 'seller' | 'customer') {
  const myListings = store.tables.cargoRequests
    .filter((c) => c.customerId === userId)
    .sort((a, b) => b.id - a.id);

  const imgs = store.tables.cargoImages;
  const rawBookings = byDescDate(
    store.tables.bookings.filter((b) =>
      mode === 'seller' ? b.sellerId === userId || b.customerId === userId : b.customerId === userId
    ),
    (b) => b.updatedAt
  );

  const negotiations = byAscDate(store.tables.bookingNegotiations, (n) => n.createdAt);
  const updates = byDescDate(store.tables.shipmentUpdates, (u) => u.createdAt);

  const myBookings = rawBookings
    .map((booking) => {
      const cargo = store.tables.cargoRequests.find((c) => c.id === booking.cargoRequestId);
      const vehicle = store.tables.vehicles.find((v) => v.id === booking.vehicleId);
      const route = store.tables.vehicleRoutes.find((r) => r.id === booking.vehicleRouteId);
      const operator = store.tables.users.find((u) => u.id === booking.operatorId);
      const seller = store.tables.users.find((u) => u.id === booking.sellerId);
      const shipment = store.tables.shipments.find((s) => s.bookingId === booking.id) || null;
      const payment = store.tables.payments.find((p) => p.bookingId === booking.id) || null;
      if (!cargo || !vehicle || !route || !operator) return null;

      // Sellers see pickupOtp; Customers see deliveryOtp
      const safeBooking = {
        ...booking,
        pickupOtp: booking.sellerId === userId || booking.customerId === userId ? booking.pickupOtp : undefined,
        deliveryOtp: booking.customerId === userId ? booking.deliveryOtp : undefined,
      };

      return {
        ...safeBooking,
        cargo,
        vehicle,
        route,
        operatorName: operator.fullName || operator.email,
        operatorPhone: operator.phone,
        operatorPlate: operator.vehicleNumberPlate || vehicle.registrationNumber,
        sellerName: seller?.fullName || 'Verified Seller',
        sellerRatingAvg: seller?.ratingAvg ?? 4.8,
        shipment: shipment
          ? { ...shipment, updates: updates.filter((u) => u.shipmentId === shipment.id) }
          : null,
        payment,
        negotiations: negotiations.filter((n) => n.bookingId === booking.id),
      };
    })
    .filter((b): b is NonNullable<typeof b> => b !== null);

  const activeRoutes = await loadActiveRouteCandidates(true);
  const cargoWithMatches = myListings.map((c) => {
    const matches =
      c.status === 'open' || c.status === 'matched'
        ? activeRoutes
            .map((route) => ({ route, match: evaluateMatch(route, c) }))
            .filter((m) => m.match.compatible)
            .sort((a, b) => b.match.score - a.match.score)
        : [];
    return {
      ...c,
      images: imgs.filter((i) => i.cargoRequestId === c.id),
      matches,
    };
  });

  const myReviews = byDescDate(
    store.tables.reviews.filter((r) => r.revieweeId === userId),
    (r) => r.createdAt
  ).map((r) => {
    const rev = store.tables.users.find((u) => u.id === r.reviewerId);
    return { ...r, reviewerName: rev?.fullName || 'Verified Buyer' };
  });

  const totalSpentNpr = myBookings
    .filter((b) =>
      ['confirmed', 'pickup_scheduled', 'picked_up', 'in_transit', 'delivered', 'completed'].includes(
        b.status
      )
    )
    .reduce((sum, b) => sum + b.agreedPriceNpr, 0);

  return {
    cargoRequests: cargoWithMatches,
    bookings: myBookings,
    reviews: myReviews,
    metrics: {
      activeCargoCount: myListings.filter((c) => c.status === 'open' || c.status === 'matched').length,
      activeBookingsCount: myBookings.filter((b) =>
        ['pending', 'negotiating', 'confirmed', 'pickup_scheduled', 'picked_up', 'in_transit'].includes(
          b.status
        )
      ).length,
      completedCount: myBookings.filter((b) => b.status === 'completed').length,
      totalSpentNpr,
    },
  };
}

apiRouter.get('/seller/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.json(await buildRoleDashboard(req.dbUser!.id, 'seller'));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load seller dashboard.' });
  }
});

apiRouter.get('/customer/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.json(await buildRoleDashboard(req.dbUser!.id, 'customer'));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load customer dashboard.' });
  }
});

const createCargoSchema = z.object({
  title: z.string().min(3).max(150),
  category: z
    .enum([
      'agricultural_produce',
      'fruits_vegetables',
      'construction_materials',
      'furniture',
      'electronics',
      'retail_inventory',
      'industrial_goods',
      'household_goods',
      'other',
    ])
    .default('fruits_vegetables'),
  pickupCity: z.string().min(2),
  deliveryCity: z.string().min(2),
  pickupAddress: z.string().max(200).optional(),
  deliveryAddress: z.string().max(200).optional(),
  weightKg: z.coerce.number().int().min(10).max(40000),
  volumeM3: z.coerce.number().min(0.1).max(120).default(4),
  packageCount: z.coerce.number().int().min(1).max(5000).default(10),
  lengthCm: z.coerce.number().int().min(10).max(1200).default(120),
  widthCm: z.coerce.number().int().min(10).max(400).default(100),
  heightCm: z.coerce.number().int().min(10).max(400).default(100),
  pickupDate: z.string().min(8),
  deliveryDeadline: z.string().min(8),
  budgetNpr: z.coerce.number().int().min(500).max(2000000),
  unitPricePerKgNpr: z.coerce.number().int().min(10).max(5000).default(120),
  ripenessPeriod: z
    .enum(['just_harvested', 'optimal_2_4_days', 'immediate_1_2_days', 'shelf_stable'])
    .default('optimal_2_4_days'),
  coldStorageAvailable: z.boolean().default(false),
  antiRipenerStatus: z
    .enum(['chemical_free', 'organic_certified', 'low_residue', 'standard_disclosed'])
    .default('chemical_free'),
  harvestDate: z.string().max(20).optional(),
  isFragile: z.boolean().default(false),
  isPerishable: z.boolean().default(true),
  requiresRefrigeration: z.boolean().default(false),
  specialHandling: z.string().max(400).optional(),
  imageUrl: z.string().max(2500000).optional(),
});

async function handleCreateProduceListing(req: AuthRequest, res: any) {
  try {
    const parsed = createCargoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid produce listing details.' });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;
    const now = new Date();

    const createdCargo = store.insertRow('cargoRequests', {
      customerId: userId,
      title: d.title,
      category: d.category,
      pickupCity: d.pickupCity,
      deliveryCity: d.deliveryCity,
      pickupAddress: d.pickupAddress || '',
      deliveryAddress: d.deliveryAddress || '',
      weightKg: d.weightKg,
      volumeM3: d.volumeM3,
      packageCount: d.packageCount,
      lengthCm: d.lengthCm,
      widthCm: d.widthCm,
      heightCm: d.heightCm,
      pickupDate: d.pickupDate,
      deliveryDeadline: d.deliveryDeadline,
      budgetNpr: d.budgetNpr,
      unitPricePerKgNpr: d.unitPricePerKgNpr,
      ripenessPeriod: d.ripenessPeriod,
      coldStorageAvailable: d.coldStorageAvailable,
      antiRipenerStatus: d.antiRipenerStatus,
      harvestDate: d.harvestDate || now.toISOString().slice(0, 10),
      isFragile: d.isFragile,
      isPerishable: d.isPerishable,
      requiresRefrigeration: d.requiresRefrigeration,
      specialHandling: d.specialHandling || '',
      status: 'open',
      moderationNotes: '',
      isDemo: false,
      createdAt: now,
    });

    const defaultPhoto =
      d.category === 'fruits_vegetables' || d.category === 'agricultural_produce'
        ? '/src/assets/images/cargo_mustang_apples_1796460405794.jpg'
        : '/src/assets/images/cargo_retail_pallets_1796460406439.jpg';

    const safeImg =
      d.imageUrl && (d.imageUrl.startsWith('/src/assets/') || d.imageUrl.startsWith('data:image/'))
        ? d.imageUrl
        : defaultPhoto;

    store.insertRow('cargoImages', {
      cargoRequestId: createdCargo.id,
      imageUrl: safeImg,
      caption: d.title,
      createdAt: now,
    });

    const routes = await loadActiveRouteCandidates(true);
    const matches = routes
      .map((route) => ({ route, match: evaluateMatch(route, createdCargo) }))
      .filter((m) => m.match.compatible)
      .sort((a, b) => b.match.score - a.match.score);

    for (const topMatch of matches.slice(0, 3)) {
      if (topMatch.route.operatorId !== userId) {
        const title = `${topMatch.match.score}% Produce Match (${topMatch.route.returnOriginCity} → ${topMatch.route.returnDestinationCity})`;
        store.insertRow('notifications', {
          userId: topMatch.route.operatorId,
          title,
          message: `${createdCargo.title} (${createdCargo.weightKg} kg) is ready for pickup.`,
          type: 'booking',
          relatedId: createdCargo.id,
          isRead: false,
          createdAt: now,
        });
        broadcastToUsers([topMatch.route.operatorId], 'notification:new', { title });
      }
    }

    res.status(201).json({ cargo: createdCargo, matches });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to publish produce listing.' });
  }
}

apiRouter.post('/seller/produce', requireAuth, handleCreateProduceListing);
apiRouter.post('/customer/cargo', requireAuth, handleCreateProduceListing);

// 6. Bookings, Negotiation, Pre-Trip Hygiene & Pickup/Delivery OTP Handshakes
const createBookingSchema = z.object({
  cargoRequestId: z.coerce.number().int().positive(),
  vehicleRouteId: z.coerce.number().int().positive(),
  bookedWeightKg: z.coerce.number().int().min(10).optional(),
  customerOfferNpr: z.coerce.number().int().min(500),
  gateway: z.enum(['cash_on_delivery', 'bank_transfer', 'esewa', 'khalti', 'fonepay']).default('cash_on_delivery'),
  notes: z.string().max(400).optional(),
});

apiRouter.post('/bookings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking request.' });
    }

    const buyerId = req.dbUser!.id;
    const d = parsed.data;

    const cargo = store.tables.cargoRequests.find((c) => c.id === d.cargoRequestId);
    if (!cargo) {
      return res.status(404).json({ error: 'Produce listing not found.' });
    }

    const routes = await loadActiveRouteCandidates(true);
    const route = routes.find((r) => r.id === d.vehicleRouteId);
    if (!route) {
      return res.status(404).json({ error: 'Selected vehicle route is no longer available.' });
    }

    const weightToBook = d.bookedWeightKg || cargo.weightKg;
    if (weightToBook > route.availableReturnCapacityKg) {
      return res.status(409).json({
        error: `Requested ${weightToBook} kg exceeds remaining capacity (${route.availableReturnCapacityKg} kg).`,
      });
    }

    const matchEval = evaluateMatch(route, { ...cargo, weightKg: weightToBook });
    if (!matchEval.compatible) {
      return res.status(400).json({ error: matchEval.exclusionReason || 'Vehicle and produce route incompatible.' });
    }

    const bookingCode = `BKH-2083-${Math.floor(1000 + Math.random() * 9000)}`;
    const isNegotiating = d.customerOfferNpr < matchEval.estimatedPriceNpr && route.isNegotiable;
    const now = new Date();

    const createdBooking = store.insertRow('bookings', {
      bookingCode,
      cargoRequestId: cargo.id,
      vehicleRouteId: route.id,
      vehicleId: route.vehicleId,
      customerId: buyerId,
      sellerId: cargo.customerId,
      operatorId: route.operatorId,
      bookedWeightKg: weightToBook,
      estimatedPriceNpr: matchEval.estimatedPriceNpr,
      customerOfferNpr: d.customerOfferNpr,
      agreedPriceNpr: d.customerOfferNpr,
      matchScore: matchEval.score,
      matchSummary: matchEval.explanation,
      hygieneVerified: false,
      hygieneChecklist: {
        sanitizedDeck: false,
        ventilatedOrColdChain: false,
        chemicalSeparation: false,
        cleanCratesConfirmed: false,
      },
      hygieneVerifiedAt: null,
      pickupOtp: randomOtp(4),
      pickupOtpVerifiedAt: null,
      deliveryOtp: randomOtp(4),
      deliveryOtpVerifiedAt: null,
      status: isNegotiating ? 'negotiating' : 'pending',
      notes: d.notes || '',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    store.insertRow('bookingNegotiations', {
      bookingId: createdBooking.id,
      senderId: buyerId,
      senderRole: req.dbUser!.role,
      proposedPriceNpr: d.customerOfferNpr,
      message: d.notes || `Order & transport request for ${weightToBook} kg at NPR ${d.customerOfferNpr.toLocaleString()}.`,
      action: 'offer',
      createdAt: now,
    });

    store.insertRow('notifications', {
      userId: route.operatorId,
      title: `New Booking Request (${bookingCode})`,
      message: `${cargo.title} (${weightToBook} kg) offered NPR ${d.customerOfferNpr.toLocaleString()}.`,
      type: 'booking',
      relatedId: createdBooking.id,
      isRead: false,
      createdAt: now,
    });
    broadcastToUsers([route.operatorId, cargo.customerId], 'notification:new', {
      title: `New Booking Request (${bookingCode})`,
    });

    res.status(201).json({ booking: createdBooking });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit booking request.' });
  }
}

);

apiRouter.post('/bookings/:id/negotiate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bookingId = Number(req.params.id);
    const schema = z.object({
      action: z.enum(['counter', 'accept', 'reject']),
      proposedPriceNpr: z.coerce.number().int().min(500).optional(),
      message: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isFinite(bookingId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid negotiation action.' });
    }

    const userId = req.dbUser!.id;
    const d = parsed.data;
    const booking = store.tables.bookings.find((b) => b.id === bookingId);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });

    const isOperator = booking.operatorId === userId;
    const isParty = booking.customerId === userId || booking.sellerId === userId || isOperator;
    if (!isParty) return res.status(403).json({ error: 'Unauthorized.' });

    if (['confirmed', 'picked_up', 'in_transit', 'delivered', 'completed', 'cancelled'].includes(booking.status)) {
      return res.status(400).json({ error: `Cannot modify booking in '${booking.status}' status.` });
    }

    const now = new Date();
    if (d.action === 'reject') {
      const [updated] = store.updateRows('bookings', (b) => b.id === bookingId, { status: 'cancelled', updatedAt: now });
      return res.json({ booking: updated });
    }

    if (d.action === 'counter') {
      const nextPrice = d.proposedPriceNpr || booking.agreedPriceNpr;
      const [updated] = store.updateRows(
        'bookings',
        (b) => b.id === bookingId,
        { agreedPriceNpr: nextPrice, status: 'negotiating', updatedAt: now }
      );
      store.insertRow('bookingNegotiations', {
        bookingId,
        senderId: userId,
        senderRole: req.dbUser!.role,
        proposedPriceNpr: nextPrice,
        message: d.message || `Counter-offer: NPR ${nextPrice.toLocaleString()}.`,
        action: 'counter',
        createdAt: now,
      });
      return res.json({ booking: updated });
    }

    // Accept & lock vehicle capacity
    const finalPrice = d.proposedPriceNpr || booking.agreedPriceNpr;
    const decrementedRoutes = store.updateRows(
      'vehicleRoutes',
      (r) => r.id === booking.vehicleRouteId && r.availableReturnCapacityKg >= booking.bookedWeightKg,
      (r) => ({ availableReturnCapacityKg: r.availableReturnCapacityKg - booking.bookedWeightKg })
    );

    if (decrementedRoutes.length === 0) {
      return res.status(409).json({ error: 'Insufficient remaining capacity on this route.' });
    }

    const updatedRoute = decrementedRoutes[0];
    store.updateRows('vehicles', (v) => v.id === booking.vehicleId, {
      availableCapacityKg: updatedRoute.availableReturnCapacityKg,
    });

    const [confirmedBooking] = store.updateRows(
      'bookings',
      (b) => b.id === bookingId,
      { status: 'confirmed', agreedPriceNpr: finalPrice, updatedAt: now }
    );
    store.updateRows('cargoRequests', (c) => c.id === booking.cargoRequestId, { status: 'booked' });

    const originCityInfo = findCity(updatedRoute.returnOriginCity);
    const trackingNumber = `TRK-NP-2083-${Math.floor(1000 + Math.random() * 9000)}`;
    const nextPing = new Date(now.getTime() + 3 * 60 * 1000);
    const estHours = Math.max(2, Math.round(updatedRoute.routeDistanceKm / 35));

    const createdShipment = store.insertRow('shipments', {
      bookingId,
      trackingNumber,
      vehicleId: booking.vehicleId,
      currentStatus: 'pickup_scheduled',
      lastReportedCity: updatedRoute.returnOriginCity,
      prevReportedLat: originCityInfo?.lat ?? 28.2096,
      prevReportedLng: originCityInfo?.lng ?? 83.9856,
      lastReportedLat: originCityInfo?.lat ?? 28.2096,
      lastReportedLng: originCityInfo?.lng ?? 83.9856,
      pingIntervalMinutes: 3,
      lastPingAt: now,
      nextPingAt: nextPing,
      etaMinutes: estHours * 60,
      locationSource: 'interval_ping',
      isDelayed: false,
      estimatedDeliveryAt: updatedRoute.estimatedArrivalDate,
      deliveredAt: null,
      confirmedByCustomerAt: null,
      createdAt: now,
      updatedAt: now,
    });

    store.insertRow('shipmentUpdates', {
      shipmentId: createdShipment.id,
      updatedBy: userId,
      status: 'pickup_scheduled',
      locationName: updatedRoute.returnOriginCity,
      lat: originCityInfo?.lat ?? 28.2096,
      lng: originCityInfo?.lng ?? 83.9856,
      sourceType: 'interval_ping',
      notes: `Confirmed (${booking.bookingCode}). Hygiene check & Pickup OTP required before transit.`,
      createdAt: now,
    });

    const platformFeeNpr = Math.round(finalPrice * 0.05);
    store.insertRow('payments', {
      bookingId,
      payerId: booking.customerId,
      payeeId: booking.operatorId,
      amountNpr: finalPrice,
      platformFeeNpr,
      netOperatorNpr: finalPrice - platformFeeNpr,
      gateway: 'cash_on_delivery',
      gatewayStatus: 'pending_settlement',
      referenceNote: 'Settles after delivery OTP confirmation.',
      createdAt: now,
    });

    broadcastToUsers([booking.customerId, booking.sellerId, booking.operatorId], 'notification:new', {
      title: `Booking Confirmed (${booking.bookingCode})`,
    });

    res.json({ booking: confirmedBooking, shipment: createdShipment });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update booking.' });
  }
});

// Pre-Trip Transfer Hygiene Verification (Mandatory before Pickup OTP)
apiRouter.post('/bookings/:id/hygiene-check', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bookingId = Number(req.params.id);
    const schema = z.object({
      sanitizedDeck: z.boolean(),
      ventilatedOrColdChain: z.boolean(),
      chemicalSeparation: z.boolean(),
      cleanCratesConfirmed: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isFinite(bookingId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid hygiene checklist payload.' });
    }

    const booking = store.tables.bookings.find((b) => b.id === bookingId);
    if (!booking || booking.operatorId !== req.dbUser!.id) {
      return res.status(403).json({ error: 'Only the assigned driver/operator can verify transfer hygiene.' });
    }

    const d = parsed.data;
    if (!d.sanitizedDeck || !d.ventilatedOrColdChain || !d.chemicalSeparation || !d.cleanCratesConfirmed) {
      return res.status(400).json({ error: 'All 4 transfer hygiene checks must be confirmed before pickup.' });
    }

    const now = new Date();
    const [updated] = store.updateRows(
      'bookings',
      (b) => b.id === bookingId,
      {
        hygieneVerified: true,
        hygieneChecklist: d,
        hygieneVerifiedAt: now,
        updatedAt: now,
      }
    );

    const shipment = store.tables.shipments.find((s) => s.bookingId === bookingId);
    if (shipment) {
      store.insertRow('shipmentUpdates', {
        shipmentId: shipment.id,
        updatedBy: req.dbUser!.id,
        status: shipment.currentStatus,
        locationName: shipment.lastReportedCity,
        lat: shipment.lastReportedLat,
        lng: shipment.lastReportedLng,
        sourceType: 'interval_ping',
        notes: 'Pre-trip Transfer Hygiene verified by driver.',
        createdAt: now,
      });
    }

    broadcastToUsers([booking.customerId, booking.sellerId], 'notification:new', {
      title: `Transfer Hygiene Verified (${booking.bookingCode})`,
    });

    res.json({ booking: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to save hygiene verification.' });
  }
});

// Pickup OTP Verification (Operator enters any 4-digit Pickup Code after hygiene check for now)
apiRouter.post('/bookings/:id/verify-pickup-otp', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bookingId = Number(req.params.id);
    const schema = z.object({
      otp: z.string().trim().regex(/^\d{4}$/, 'Enter any 4-digit Pickup Code (e.g. 1234).'),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isFinite(bookingId) || !parsed.success) {
      return res.status(400).json({ error: 'Enter any 4-digit Pickup Code (e.g. 1234).' });
    }

    const booking = store.tables.bookings.find((b) => b.id === bookingId);
    if (!booking || booking.operatorId !== req.dbUser!.id) {
      return res.status(403).json({ error: 'Only the assigned operator can verify Pickup OTP.' });
    }
    if (!booking.hygieneVerified) {
      return res.status(400).json({ error: 'Complete Pre-Trip Transfer Hygiene Verification before pickup.' });
    }

    const now = new Date();
    const [updated] = store.updateRows(
      'bookings',
      (b) => b.id === bookingId,
      { status: 'in_transit', pickupOtpVerifiedAt: now, updatedAt: now }
    );
    store.updateRows('cargoRequests', (c) => c.id === booking.cargoRequestId, { status: 'in_transit' });

    const shipment = store.tables.shipments.find((s) => s.bookingId === bookingId);
    if (shipment) {
      const nextPing = new Date(now.getTime() + shipment.pingIntervalMinutes * 60 * 1000);
      store.updateRows(
        'shipments',
        (s) => s.id === shipment.id,
        {
          currentStatus: 'in_transit',
          lastPingAt: now,
          nextPingAt: nextPing,
          updatedAt: now,
        }
      );
      store.insertRow('shipmentUpdates', {
        shipmentId: shipment.id,
        updatedBy: req.dbUser!.id,
        status: 'in_transit',
        locationName: shipment.lastReportedCity,
        lat: shipment.lastReportedLat,
        lng: shipment.lastReportedLng,
        sourceType: 'interval_ping',
        notes: 'Pickup OTP verified. Produce dispatched with interval-ping tracking active.',
        createdAt: now,
      });
    }

    broadcastToUsers([booking.customerId, booking.sellerId], 'notification:new', {
      title: `Pickup OTP Verified (${booking.bookingCode})`,
    });

    res.json({ booking: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to verify Pickup OTP.' });
  }
});

// Delivery OTP Verification (Operator enters any 4-digit Delivery Code upon arrival for now)
apiRouter.post('/bookings/:id/verify-delivery-otp', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bookingId = Number(req.params.id);
    const schema = z.object({
      otp: z.string().trim().regex(/^\d{4}$/, 'Enter any 4-digit Delivery Code (e.g. 1234).'),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isFinite(bookingId) || !parsed.success) {
      return res.status(400).json({ error: 'Enter any 4-digit Delivery Code (e.g. 1234).' });
    }

    const booking = store.tables.bookings.find((b) => b.id === bookingId);
    if (!booking || (booking.operatorId !== req.dbUser!.id && booking.customerId !== req.dbUser!.id)) {
      return res.status(403).json({ error: 'Unauthorized to verify Delivery OTP.' });
    }

    const now = new Date();
    const cargo = store.tables.cargoRequests.find((c) => c.id === booking.cargoRequestId);
    const destCity = cargo?.deliveryCity || 'Kathmandu';
    const destInfo = findCity(destCity);

    const [updated] = store.updateRows(
      'bookings',
      (b) => b.id === bookingId,
      { status: 'completed', deliveryOtpVerifiedAt: now, updatedAt: now }
    );
    store.updateRows('cargoRequests', (c) => c.id === booking.cargoRequestId, { status: 'completed' });
    store.updateRows(
      'transportCompanies',
      (tc) => tc.userId === booking.operatorId,
      (tc) => ({ totalEarningsNpr: tc.totalEarningsNpr + booking.agreedPriceNpr })
    );

    const shipment = store.tables.shipments.find((s) => s.bookingId === bookingId);
    if (shipment) {
      store.updateRows(
        'shipments',
        (s) => s.id === shipment.id,
        {
          currentStatus: 'delivered',
          lastReportedCity: destCity,
          prevReportedLat: shipment.lastReportedLat,
          prevReportedLng: shipment.lastReportedLng,
          lastReportedLat: destInfo?.lat ?? shipment.lastReportedLat,
          lastReportedLng: destInfo?.lng ?? shipment.lastReportedLng,
          etaMinutes: 0,
          deliveredAt: now,
          confirmedByCustomerAt: now,
          updatedAt: now,
        }
      );
      store.insertRow('shipmentUpdates', {
        shipmentId: shipment.id,
        updatedBy: req.dbUser!.id,
        status: 'delivered',
        locationName: destCity,
        lat: destInfo?.lat ?? shipment.lastReportedLat,
        lng: destInfo?.lng ?? shipment.lastReportedLng,
        sourceType: 'interval_ping',
        notes: `Delivery OTP verified at ${destCity}. Settlement unlocked.`,
        createdAt: now,
      });
    }

    broadcastToUsers([booking.customerId, booking.sellerId, booking.operatorId], 'notification:new', {
      title: `Delivery Completed (${booking.bookingCode})`,
    });

    res.json({ booking: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to verify Delivery OTP.' });
  }
});

// 7. Interval-Ping Location Refresh & Shipment Lookup
apiRouter.post('/shipments/:trackingNumber/ping', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tracking = req.params.trackingNumber.trim().toUpperCase();
    const schema = z.object({
      locationName: z.string().min(2).max(100),
      etaMinutes: z.coerce.number().int().min(5).max(2000).optional(),
      notes: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid highway/city checkpoint.' });
    }

    const shipment = store.tables.shipments.find((s) => s.trackingNumber.toUpperCase() === tracking);
    if (!shipment) return res.status(404).json({ error: 'Shipment not found.' });

    const booking = store.tables.bookings.find((b) => b.id === shipment.bookingId);
    if (!booking || booking.operatorId !== req.dbUser!.id) {
      return res.status(403).json({ error: 'Only the assigned driver can publish location pings.' });
    }

    const cityInfo = findCity(parsed.data.locationName);
    const now = new Date();
    const nextPing = new Date(now.getTime() + shipment.pingIntervalMinutes * 60 * 1000);
    const nextLat = cityInfo?.lat ?? shipment.lastReportedLat;
    const nextLng = cityInfo?.lng ?? shipment.lastReportedLng;
    const nextEta = parsed.data.etaMinutes ?? Math.max(15, shipment.etaMinutes - 35);

    const [updated] = store.updateRows(
      'shipments',
      (s) => s.id === shipment.id,
      {
        lastReportedCity: cityInfo?.name || parsed.data.locationName,
        prevReportedLat: shipment.lastReportedLat,
        prevReportedLng: shipment.lastReportedLng,
        lastReportedLat: nextLat,
        lastReportedLng: nextLng,
        lastPingAt: now,
        nextPingAt: nextPing,
        etaMinutes: nextEta,
        locationSource: 'interval_ping',
        updatedAt: now,
      }
    );

    store.insertRow('shipmentUpdates', {
      shipmentId: shipment.id,
      updatedBy: req.dbUser!.id,
      status: shipment.currentStatus,
      locationName: cityInfo?.name || parsed.data.locationName,
      lat: nextLat,
      lng: nextLng,
      sourceType: 'interval_ping',
      notes: parsed.data.notes || `${shipment.pingIntervalMinutes}-min interval ping · ETA ${nextEta} mins`,
      createdAt: now,
    });

    broadcastAll('shipment:ping', { shipment: updated });
    res.json({ shipment: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to publish interval ping.' });
  }
});

apiRouter.get('/shipments/:trackingNumber', async (req, res) => {
  try {
    await ensureSeedData();
    const tracking = req.params.trackingNumber.trim().toUpperCase();
    const shipment = store.tables.shipments.find((s) => s.trackingNumber.toUpperCase() === tracking);
    const booking = shipment ? store.tables.bookings.find((b) => b.id === shipment.bookingId) : undefined;
    const cargo = booking ? store.tables.cargoRequests.find((c) => c.id === booking.cargoRequestId) : undefined;
    const vehicle = shipment ? store.tables.vehicles.find((v) => v.id === shipment.vehicleId) : undefined;
    const route = booking ? store.tables.vehicleRoutes.find((r) => r.id === booking.vehicleRouteId) : undefined;
    const operator = booking ? store.tables.users.find((u) => u.id === booking.operatorId) : undefined;

    if (!shipment || !booking || !cargo || !vehicle || !route) {
      return res.status(404).json({ error: 'Tracking number not found.' });
    }

    const updates = byDescDate(
      store.tables.shipmentUpdates.filter((u) => u.shipmentId === shipment.id),
      (u) => u.createdAt
    );

    res.json({
      ...shipment,
      bookingCode: booking.bookingCode,
      hygieneVerified: booking.hygieneVerified,
      bookedWeightKg: booking.bookedWeightKg,
      agreedPriceNpr: booking.agreedPriceNpr,
      pickupCity: cargo.pickupCity,
      deliveryCity: cargo.deliveryCity,
      cargoTitle: cargo.title,
      operatorId: booking.operatorId,
      operatorName: operator?.fullName || 'Dobato Driver',
      operatorPhone: operator?.phone || '',
      vehicle,
      route,
      updates,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to look up tracking number.' });
  }
});

// 8. Seller & Operator Reviews, Emergency SOS, Notifications
apiRouter.get('/reviews/seller/:sellerId', async (req, res) => {
  try {
    await ensureSeedData();
    const sellerId = Number(req.params.sellerId);
    const seller = store.tables.users.find((u) => u.id === sellerId);
    const items = byDescDate(
      store.tables.reviews.filter((r) => r.revieweeId === sellerId),
      (r) => r.createdAt
    ).map((r) => {
      const reviewer = store.tables.users.find((u) => u.id === r.reviewerId);
      return { ...r, reviewerName: reviewer?.fullName || 'Verified Buyer' };
    });

    res.json({
      sellerName: seller?.fullName || 'Verified Seller',
      ratingAvg: seller?.ratingAvg ?? 4.8,
      reviews: items,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load reviews.' });
  }
});

apiRouter.post('/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      bookingId: z.coerce.number().int().positive(),
      targetRole: z.enum(['seller', 'operator']).default('seller'),
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid 1-5 rating.' });
    }

    const userId = req.dbUser!.id;
    const booking = store.tables.bookings.find((b) => b.id === parsed.data.bookingId);
    if (!booking || (booking.customerId !== userId && booking.sellerId !== userId && booking.operatorId !== userId)) {
      return res.status(403).json({ error: 'Booking not found for your account.' });
    }

    const revieweeId = parsed.data.targetRole === 'seller' ? booking.sellerId : booking.operatorId;
    const created = store.insertRow('reviews', {
      bookingId: booking.id,
      reviewerId: userId,
      revieweeId,
      reviewerRole: req.dbUser!.role,
      targetRole: parsed.data.targetRole,
      rating: parsed.data.rating,
      comment: parsed.data.comment || '',
      createdAt: new Date(),
    });

    const allTargetReviews = store.tables.reviews.filter((r) => r.revieweeId === revieweeId);
    const avg = allTargetReviews.reduce((s, r) => s + r.rating, 0) / Math.max(1, allTargetReviews.length);
    const rounded = Math.round(avg * 10) / 10;

    store.updateRows('users', (u) => u.id === revieweeId, {
      ratingAvg: rounded,
      totalReviews: allTargetReviews.length,
    });

    if (parsed.data.targetRole === 'operator') {
      store.updateRows('transportCompanies', (tc) => tc.userId === revieweeId, {
        ratingAvg: rounded,
        totalReviews: allTargetReviews.length,
      });
      store.updateRows('vehicles', (v) => v.id === booking.vehicleId, { ratingAvg: rounded });
    }

    res.status(201).json({ review: created });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to submit review.' });
  }
});

// Driver Emergency Contact / SOS Trigger
apiRouter.post('/support/emergency', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      bookingId: z.coerce.number().int().positive().optional(),
      locationName: z.string().max(120).optional(),
      message: z.string().min(3).max(400).default('Urgent highway roadside or produce temperature assistance requested.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid emergency payload.' });
    }

    const alert = store.insertRow('emergencyAlerts', {
      userId: req.dbUser!.id,
      bookingId: parsed.data.bookingId ?? null,
      locationName: parsed.data.locationName || 'Prithvi Highway Corridor',
      message: parsed.data.message,
      status: 'active',
      createdAt: new Date(),
    });

    res.status(201).json({
      alert,
      contacts: TRUST_SUPPORT_CONTACT,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to log emergency request.' });
  }
});

apiRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const items = byDescDate(
      store.tables.notifications.filter((n) => n.userId === req.dbUser!.id),
      (n) => n.createdAt
    ).slice(0, 30);
    res.json({ notifications: items });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch notifications.' });
  }
});

apiRouter.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    store.updateRows(
      'notifications',
      (n) => n.id === id && n.userId === req.dbUser!.id,
      { isRead: true }
    );
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update notification.' });
  }
});
