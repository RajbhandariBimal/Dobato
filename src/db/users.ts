import { store } from '../db/index.ts';

export type DobatoRole = 'seller' | 'operator' | 'customer';

function makeReferralCode(nameOrEmail: string): string {
  const prefix = (nameOrEmail.replace(/[^a-zA-Z]/g, '').slice(0, 4) || 'DOBA').toUpperCase();
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${prefix}${suffix}`;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  preferredRole: DobatoRole = 'customer',
  phone = ''
) {
  try {
    const normalizedEmail = email.toLowerCase();
    const existing = store.tables.users.find((u) => u.uid === uid);

    if (existing) {
      if (existing.role === 'admin') {
        const [updated] = store.updateRows(
          'users',
          (u) => u.id === existing.id,
          { role: 'customer', updatedAt: new Date() }
        );
        return updated;
      }
      return existing;
    }

    const now = new Date();
    const created = store.insertRow('users', {
      uid,
      email: normalizedEmail,
      fullName: displayName || normalizedEmail.split('@')[0],
      phone,
      role: preferredRole,
      preferredLanguage: 'en',
      isVerified: true,
      drivingLicenseNumber: '',
      nagariktaNumber: '',
      vehicleNumberPlate: '',
      operatorVerificationStatus: preferredRole === 'operator' ? 'pending' : 'unverified',
      referralCode: makeReferralCode(displayName || normalizedEmail),
      referredByCode: '',
      rewardBalanceNpr: 500, // Built-in NPR 500 welcome credit
      ratingAvg: 4.8,
      totalReviews: 0,
      isSuspended: false,
      isActive: true,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    const hasProfile = store.tables.userProfiles.some((p) => p.userId === created.id);
    if (!hasProfile) {
      store.insertRow('userProfiles', {
        userId: created.id,
        profileType: preferredRole === 'seller' ? 'farmer' : 'personal',
        businessName: '',
        district: 'Kathmandu',
        city: 'Kathmandu',
        address: '',
        panVatNumber: '',
        savedRoutes: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to verify user account right now.', { cause: error });
  }
}

export async function getUserBundle(userId: number) {
  try {
    const user = store.tables.users.find((u) => u.id === userId);
    if (!user) return null;

    const profile = store.tables.userProfiles.find((p) => p.userId === userId) || null;
    const company = store.tables.transportCompanies.find((c) => c.userId === userId) || null;

    return { user, profile, company };
  } catch (error) {
    console.error('Database getUserBundle failed:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}
