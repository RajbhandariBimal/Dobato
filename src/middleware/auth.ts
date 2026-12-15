import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { verifyDemoSessionToken } from '../server/adminAuth.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    fullName: string;
    phone: string | null;
    role: string;
    preferredLanguage: string;
    isVerified: boolean;
    drivingLicenseNumber: string | null;
    nagariktaNumber: string | null;
    vehicleNumberPlate: string | null;
    operatorVerificationStatus: string;
    referralCode: string;
    referredByCode: string | null;
    rewardBalanceNpr: number;
    ratingAvg: number;
    totalReviews: number;
    isSuspended: boolean;
    isActive: boolean;
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const demoClaims = verifyDemoSessionToken(token);
    if (demoClaims) {
      const dbUser = await getOrCreateUser(demoClaims.uid, demoClaims.email);
      if (dbUser.isSuspended || !dbUser.isActive) {
        return res.status(403).json({
          error: dbUser.isSuspended
            ? 'Your account has been suspended.'
            : 'Your account has been deactivated.',
        });
      }
      req.dbUser = dbUser;
      return next();
    }

    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;

    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || `${decodedToken.uid}@dobato.nepal`,
      decodedToken.name
    );

    if (dbUser.isSuspended || !dbUser.isActive) {
      return res.status(403).json({
        error: dbUser.isSuspended
          ? 'Your account has been suspended.'
          : 'Your account has been deactivated.',
      });
    }

    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};
