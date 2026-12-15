import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

export type DobatoUserRole = 'seller' | 'operator' | 'customer';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: DobatoUserRole;
  preferredLanguage: 'en' | 'ne';
  isVerified: boolean;
  drivingLicenseNumber?: string | null;
  nagariktaNumber?: string | null;
  vehicleNumberPlate?: string | null;
  operatorVerificationStatus?: string;
  referralCode?: string;
  referredByCode?: string | null;
  rewardBalanceNpr?: number;
  ratingAvg?: number;
  totalReviews?: number;
  isSuspended: boolean;
  isActive: boolean;
}

export interface UserProfile {
  id: number;
  userId: number;
  profileType: 'personal' | 'business' | 'farmer';
  businessName: string;
  district: string;
  city: string;
  address: string;
  panVatNumber: string;
  savedRoutes: Array<{ origin: string; destination: string }>;
}

export interface TransportCompany {
  id: number;
  userId: number;
  companyName: string;
  registrationNumber: string;
  panNumber: string;
  headquartersCity: string;
  contactPhone: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  totalEarningsNpr: number;
  ratingAvg: number;
  totalReviews: number;
}

export interface WsEventPayload {
  event: string;
  payload: any;
  receivedAt: number;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  dbUser: DbUser | null;
  profile: UserProfile | null;
  company: TransportCompany | null;
  unreadNotificationsCount: number;
  unreadMessagesCount: number;
  setUnreadMessagesCount: React.Dispatch<React.SetStateAction<number>>;
  wsConnected: boolean;
  lastWsEvent: WsEventPayload | null;
  sendWsSignal: (event: string, payload: unknown) => void;
  loading: boolean;
  authError: string | null;
  lang: 'en' | 'ne';
  setLang: (lang: 'en' | 'ne') => void;
  quickSignIn: (params: {
    fullName: string;
    identifier?: string;
    role: DobatoUserRole;
  }) => Promise<DbUser | null>;
  loginWithGoogle: (targetRole?: DobatoUserRole) => Promise<DbUser | null>;
  loginAsRoleDemo: (role: DobatoUserRole) => Promise<DbUser | null>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  switchRole: (role: DobatoUserRole) => Promise<void>;
  apiFetch: <T = any>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [company, setCompany] = useState<TransportCompany | null>(null);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastWsEvent, setLastWsEvent] = useState<WsEventPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [lang, setLangState] = useState<'en' | 'ne'>('en');

  // Keep tokens strictly in React memory (never localStorage)
  const idTokenRef = useRef<string | null>(null);
  const demoTokenRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sendWsSignal = useCallback((event: string, payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event, payload }));
    }
  }, []);

  const apiFetch = useCallback(async <T = any>(url: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }

    if (demoTokenRef.current) {
      headers.set('Authorization', `Bearer ${demoTokenRef.current}`);
    } else if (auth.currentUser) {
      const freshToken = await auth.currentUser.getIdToken();
      idTokenRef.current = freshToken;
      headers.set('Authorization', `Bearer ${freshToken}`);
    } else if (idTokenRef.current) {
      headers.set('Authorization', `Bearer ${idTokenRef.current}`);
    }

    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data as T;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser && !demoTokenRef.current) {
      setDbUser(null);
      setProfile(null);
      setCompany(null);
      setUnreadNotificationsCount(0);
      setUnreadMessagesCount(0);
      return;
    }
    try {
      const data = await apiFetch<{
        user: DbUser;
        profile: UserProfile | null;
        company: TransportCompany | null;
        unreadNotificationsCount: number;
        unreadMessagesCount: number;
      }>('/api/auth/me');
      setDbUser(data.user);
      setProfile(data.profile);
      setCompany(data.company);
      setUnreadNotificationsCount(data.unreadNotificationsCount || 0);
      setUnreadMessagesCount(data.unreadMessagesCount || 0);
      if (data.user.preferredLanguage === 'ne' || data.user.preferredLanguage === 'en') {
        setLangState(data.user.preferredLanguage);
      }
      setAuthError(null);
    } catch (err: any) {
      console.error('Failed to hydrate user profile:', err);
      setAuthError(err.message || 'Unable to sync account.');
    }
  }, [apiFetch]);

  useEffect(() => {
    let cancelled = false;

    const connectWs = async () => {
      if ((!auth.currentUser && !demoTokenRef.current) || !dbUser || cancelled) return;
      try {
        const token = demoTokenRef.current || (await auth.currentUser!.getIdToken());
        if (cancelled) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!cancelled) setWsConnected(true);
        };

        ws.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(evt.data);
            if (parsed?.event) {
              setLastWsEvent({ event: parsed.event, payload: parsed.payload, receivedAt: Date.now() });
              if (parsed.event === 'chat:message' && parsed.payload?.message?.senderId !== dbUser.id) {
                setUnreadMessagesCount((c) => c + 1);
              }
              if (parsed.event === 'notification:new') {
                setUnreadNotificationsCount((c) => c + 1);
              }
            }
          } catch {
            // ignore
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          wsRef.current = null;
          if (!cancelled && (auth.currentUser || demoTokenRef.current)) {
            reconnectTimerRef.current = setTimeout(connectWs, 3500);
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    if (dbUser) {
      connectWs();
    }

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [dbUser]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          demoTokenRef.current = null;
          idTokenRef.current = await user.getIdToken();
          await refreshProfile();
        } catch (err: any) {
          setAuthError(err.message || 'Authentication error');
        }
      } else if (!demoTokenRef.current) {
        idTokenRef.current = null;
        setDbUser(null);
        setProfile(null);
        setCompany(null);
        setUnreadNotificationsCount(0);
        setUnreadMessagesCount(0);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshProfile]);

  const quickSignIn = async (params: {
    fullName: string;
    identifier?: string;
    role: DobatoUserRole;
  }): Promise<DbUser | null> => {
    setAuthError(null);
    const res = await fetch('/api/auth/quick-signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const rawText = await res.text();
    let data: any = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(res.ok
        ? 'The server returned an invalid response.'
        : `Server returned ${res.status}: ${rawText.slice(0, 160) || 'No response body.'}`);
    }
    if (!res.ok) throw new Error(data.error || 'Sign in failed.');
    idTokenRef.current = null;
    demoTokenRef.current = data.demoSessionToken;
    setDbUser(data.user);
    setProfile(data.profile || null);
    setCompany(data.company || null);
    await refreshProfile();
    return data.user as DbUser;
  };

  const switchRole = async (role: DobatoUserRole) => {
    const data = await apiFetch<{ user: DbUser }>('/api/auth/role', {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    setDbUser(data.user);
    await refreshProfile();
  };

  const loginWithGoogle = async (targetRole?: DobatoUserRole): Promise<DbUser | null> => {
    setAuthError(null);
    try {
      demoTokenRef.current = null;
      const cred = await signInWithPopup(auth, googleAuthProvider);
      idTokenRef.current = await cred.user.getIdToken();

      if (targetRole) {
        const roleRes = await apiFetch<{ user: DbUser }>('/api/auth/role', {
          method: 'PATCH',
          body: JSON.stringify({ role: targetRole }),
        });
        await refreshProfile();
        return roleRes.user;
      }

      await refreshProfile();
      const me = await apiFetch<{ user: DbUser }>('/api/auth/me');
      return me.user;
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setAuthError(err.message || 'Google Sign-In failed.');
      }
      return null;
    }
  };

  const loginAsRoleDemo = async (role: DobatoUserRole): Promise<DbUser | null> => {
    setAuthError(null);
    try {
      const response = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const rawText = await response.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(response.ok
          ? 'The server returned an invalid response.'
          : `Server returned ${response.status}: ${rawText.slice(0, 160) || 'No response body.'}`);
      }
      if (!response.ok) {
        throw new Error(data.error || 'Role login failed.');
      }
      idTokenRef.current = null;
      demoTokenRef.current = data.demoSessionToken;
      setDbUser(data.user);
      setProfile(data.profile || null);
      setCompany(data.company || null);
      setUnreadNotificationsCount(data.unreadNotificationsCount || 0);
      setUnreadMessagesCount(data.unreadMessagesCount || 0);
      await refreshProfile();
      return data.user;
    } catch (err: any) {
      setAuthError(err.message || 'Unable to sign in.');
      return null;
    }
  };

  const logout = async () => {
    demoTokenRef.current = null;
    idTokenRef.current = null;
    if (auth.currentUser) {
      await signOut(auth);
    }
    setDbUser(null);
    setProfile(null);
    setCompany(null);
    setUnreadNotificationsCount(0);
    setUnreadMessagesCount(0);
  };

  const setLang = async (nextLang: 'en' | 'ne') => {
    setLangState(nextLang);
    if ((auth.currentUser || demoTokenRef.current) && dbUser) {
      try {
        await apiFetch('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: dbUser.fullName || 'Dobato User',
            preferredLanguage: nextLang,
          }),
        });
      } catch {
        // Non-blocking
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        dbUser,
        profile,
        company,
        unreadNotificationsCount,
        unreadMessagesCount,
        setUnreadMessagesCount,
        wsConnected,
        lastWsEvent,
        sendWsSignal,
        loading,
        authError,
        lang,
        setLang,
        quickSignIn,
        loginWithGoogle,
        loginAsRoleDemo,
        logout,
        refreshProfile,
        switchRole,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
