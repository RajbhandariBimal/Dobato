import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  HelpCircle,
  LogIn,
  Moon,
  Package,
  ShoppingBag,
  Sun,
  Truck,
} from 'lucide-react';
import { DobatoUserRole, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { EASE_OUT_IOS, GlassSegmentedTabs } from './GlassUI';

interface RoleEntryGateProps {
  onEnterRole: (targetView: 'landing' | 'marketplace' | 'seller' | 'operator' | 'customer') => void;
  onOpenHelp: () => void;
}

export const RoleEntryGate: React.FC<RoleEntryGateProps> = ({ onEnterRole, onOpenHelp }) => {
  const {
    dbUser,
    authError,
    lang,
    setLang,
    quickSignIn,
    loginAsRoleDemo,
    switchRole,
    logout,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [signInRole, setSignInRole] = useState<DobatoUserRole>('customer');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [localError, setLocalError] = useState('');

  const handleQuickSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setLocalError('Please enter your name.');
      return;
    }
    setLocalError('');
    setBusyKey('quick-signin');
    try {
      const user = await quickSignIn({
        fullName: fullName.trim(),
        identifier: identifier.trim() || undefined,
        role: signInRole,
      });
      if (user) {
        onEnterRole(signInRole);
      }
    } catch (err: any) {
      setLocalError(err?.message || 'Unable to sign in.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickRole = async (role: DobatoUserRole) => {
    setLocalError('');
    setBusyKey(`demo-${role}`);
    try {
      if (dbUser) {
        await switchRole(role);
        onEnterRole(role);
      } else {
        const user = await loginAsRoleDemo(role);
        if (user) {
          onEnterRole(role);
        }
      }
    } catch (err: any) {
      setLocalError(err?.message || 'Unable to open workspace.');
    } finally {
      setBusyKey(null);
    }
  };

  const displayError = localError || authError;

  const roleCards: Array<{
    role: DobatoUserRole;
    title: string;
    subtitle: string;
    accentColor: string;
    icon: React.ReactNode;
  }> = [
    {
      role: 'seller',
      title: 'Seller',
      subtitle: 'List fresh produce and post transport offers.',
      accentColor: '#A7BB8B',
      icon: <ShoppingBag className="w-5 h-5" />,
    },
    {
      role: 'operator',
      title: 'Freelance Driver',
      subtitle: 'Browse seller offers, accept fares & deliver.',
      accentColor: '#D3DB9E',
      icon: <Truck className="w-5 h-5" />,
    },
    {
      role: 'customer',
      title: 'Customer',
      subtitle: 'Order farm produce and track your truck live.',
      accentColor: '#6A7F4B',
      icon: <Package className="w-5 h-5" />,
    },
  ];

  return (
    <div className="min-h-screen dobato-glass-canvas flex flex-col justify-between py-6 px-4 sm:px-6 lg:px-8">
      {/* Top Bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 pb-4 border-b border-[#1B2A1F]/18 dark:border-[#EEF0E3]/20">
        <div className="inline-flex items-center gap-2.5 shrink-0">
          <svg width="30" height="30" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect
              x="1"
              y="1"
              width="26"
              height="26"
              rx="2"
              className="fill-[#22332A] stroke-[#D3DB9E]"
              strokeWidth="1.25"
            />
            <path
              d="M14 5V23M7 18L14 11L21 18M9 12L14 7L19 12"
              stroke="#D3DB9E"
              strokeWidth="1.6"
              strokeLinecap="square"
            />
          </svg>
          <span className="font-masthead text-2xl sm:text-3xl tracking-wide text-[#1B2A1F] dark:text-[#EEF0E3]">
            DOBATO
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="px-3.5 py-2 rounded-[2px] border border-[#1B2A1F]/22 dark:border-[#EEF0E3]/28 bg-[#E2E7D3] dark:bg-[#22332A] text-[#1B2A1F] dark:text-[#EEF0E3] text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-[#D3DB9E]" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#3E5530]" />
                <span>Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'ne' : 'en')}
            className="px-3.5 py-2 rounded-[2px] glass-input text-sm font-semibold"
          >
            {lang === 'en' ? 'नेपाली' : 'English'}
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            className="px-3.5 py-2 rounded-[2px] bg-[#22332A] text-[#EEF0E3] hover:bg-[#3E5530] border border-[#EEF0E3]/25 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-[#D3DB9E]" />
            <span>Help</span>
          </button>
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto my-6 space-y-6">
        {/* Canopy Banner Masthead */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: EASE_OUT_IOS }}
          className="surface-canopy has-grain p-7 sm:p-10 text-center space-y-4"
        >
          <h1 className="font-masthead text-4xl sm:text-6xl text-[#EEF0E3] tracking-tight">
            FRESH PRODUCE · RETURN TRUCKS
          </h1>

          <p className="font-editorial font-light text-lg sm:text-2xl text-[#EEF0E3]/90 max-w-2xl mx-auto">
            Farmers, freelance drivers, and buyers — connected across Nepal.
          </p>

          {dbUser && (
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-[2px] bg-[#111A14]/60 border border-[#EEF0E3]/30 text-sm text-[#EEF0E3]">
              <span>
                Signed in as <strong>{dbUser.fullName}</strong> (
                <span className="capitalize text-[#D3DB9E] font-semibold">{dbUser.role}</span>)
              </span>
              <button
                type="button"
                onClick={logout}
                className="font-semibold text-red-300 hover:text-red-200 underline"
              >
                Sign Out
              </button>
            </div>
          )}
        </motion.div>

        {displayError && (
          <div className="p-4 rounded-[3px] bg-red-950/85 border border-red-400/50 text-sm font-semibold text-red-100 text-center">
            {displayError}
          </div>
        )}

        {/* Instant Role Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {roleCards.map((card, idx) => (
            <motion.div
              key={card.role}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.04 + idx * 0.04, ease: EASE_OUT_IOS }}
              className="surface-paper p-6 flex flex-col justify-between space-y-5"
              style={{ borderTopWidth: '3px', borderTopColor: card.accentColor }}
            >
              <div>
                <div className="w-11 h-11 rounded-[2px] bg-[#22332A] text-[#D3DB9E] flex items-center justify-center">
                  {card.icon}
                </div>
                <h2 className="mt-4 font-editorial text-2xl sm:text-3xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                  {card.title}
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#47584A] dark:text-[#C8D3B3] leading-relaxed">
                  {card.subtitle}
                </p>
              </div>

              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => handleQuickRole(card.role)}
                className="btn-framed-primary w-full py-3 text-sm disabled:opacity-60"
              >
                <span>
                  {busyKey === `demo-${card.role}`
                    ? 'Opening...'
                    : `Enter as ${card.title}`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </div>

        {/* Direct Sign-In (No OTP) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.08, ease: EASE_OUT_IOS }}
          className="surface-paper p-6 sm:p-7 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#1B2A1F]/18 dark:border-[#EEF0E3]/20">
            <div className="flex items-center gap-2.5">
              <LogIn className="w-5 h-5 text-[#3E5530] dark:text-[#D3DB9E]" />
              <h2 className="font-editorial text-xl sm:text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                Quick Sign In
              </h2>
            </div>
            <GlassSegmentedTabs
              layoutId="signin-role-tabs"
              activeId={signInRole}
              onChange={(r) => setSignInRole(r)}
              items={[
                { id: 'seller', label: 'Seller' },
                { id: 'operator', label: 'Driver' },
                { id: 'customer', label: 'Customer' },
              ]}
            />
          </div>

          <form onSubmit={handleQuickSignIn} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Yujash Pradhan / Dorje"
                className="glass-input w-full px-3.5 py-2.5 text-base"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                Phone or Email (Optional)
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="9841234567"
                className="glass-input w-full px-3.5 py-2.5 text-base tabular-nums"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={busyKey !== null}
                className="btn-framed-primary w-full py-3 text-sm disabled:opacity-60"
              >
                <span>{busyKey === 'quick-signin' ? 'Signing In...' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </motion.div>
      </div>

      {/* Quick Browse Links */}
      <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-center gap-6 text-sm pt-2">
        <button
          type="button"
          onClick={() => onEnterRole('marketplace')}
          className="font-semibold text-[#3E5530] dark:text-[#D3DB9E] hover:underline inline-flex items-center gap-1.5"
        >
          <span>Browse Marketplace</span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <span className="opacity-30">|</span>
        <button
          type="button"
          onClick={() => onEnterRole('landing')}
          className="font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] hover:underline inline-flex items-center gap-1.5"
        >
          <span>Live Map</span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <span className="opacity-30">|</span>
        <button
          type="button"
          onClick={onOpenHelp}
          className="font-semibold text-[#6B4A2F] dark:text-[#C9C98A] hover:underline inline-flex items-center gap-1.5"
        >
          <span>Help &amp; Support</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
