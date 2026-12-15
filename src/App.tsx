import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Bell, HelpCircle, LogOut, MessageSquare, Moon, Settings, Sun, Video } from 'lucide-react';
import { AuthProvider, DobatoUserRole, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LandingView, MarketplaceStats } from './components/LandingView';
import { MarketplaceView } from './components/MarketplaceView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { OperatorDashboard, OperatorTabId } from './components/OperatorDashboard';
import { ChatPanel } from './components/ChatPanel';
import { RoleEntryGate } from './components/RoleEntryGate';
import { HelpSupportModal } from './components/HelpSupportModal';
import { SettingsModal } from './components/SettingsModal';
import { OnboardingTour } from './components/OnboardingTour';
import { VideoCallModal, VideoCallTarget } from './components/VideoCallModal';
import { EASE_OUT_IOS, GlassViewTransition } from './components/GlassUI';
import { TourStep } from './onboarding/tourSteps';
import { useOnboardingTour } from './onboarding/useOnboardingTour';
import { TRANSLATIONS } from './shared/nepalData';

type AppView = 'landing' | 'marketplace' | 'seller' | 'operator' | 'customer' | 'chat';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

const DobatoShell: React.FC = () => {
  const {
    dbUser,
    loading: authLoading,
    authError,
    lang,
    setLang,
    logout,
    switchRole,
    unreadNotificationsCount,
    unreadMessagesCount,
    lastWsEvent,
    refreshProfile,
    apiFetch,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const t = TRANSLATIONS[lang];
  const [hasEnteredApp, setHasEnteredApp] = useState(false);
  const [view, setView] = useState<AppView>('landing');
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [liveNotice, setLiveNotice] = useState<{ text: string; conversationId?: number } | null>(null);
  const [routes, setRoutes] = useState<any[]>([]);
  const [cargoRequests, setCargoRequests] = useState<any[]>([]);
  const [sampleShipments, setSampleShipments] = useState<any[]>([]);
  const [stats, setStats] = useState<MarketplaceStats>({
    activeReturnRoutes: 0,
    totalAvailableCapacityKg: 0,
    openCargoRequests: 0,
    verifiedOperators: 0,
    completedDeliveries: 0,
    totalBookings: 0,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [videoCallTarget, setVideoCallTarget] = useState<VideoCallTarget | null>(null);
  const [marketplaceTab, setMarketplaceTab] = useState<'cargo' | 'vehicles' | 'tracking'>('cargo');
  const [customerTab, setCustomerTab] = useState<'overview' | 'post' | 'bookings' | 'profile'>('overview');
  const [operatorTab, setOperatorTab] = useState<OperatorTabId>('offers');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [activeTripId, setActiveTripId] = useState<string>('trip-pkr-ktm');

  const handleNavigateForTourStep = useCallback((step: TourStep) => {
    setView(step.view);
    if (step.view === 'marketplace' && (step.subTab === 'cargo' || step.subTab === 'vehicles' || step.subTab === 'tracking')) {
      setMarketplaceTab(step.subTab);
    } else if (
      (step.view === 'customer' || step.view === 'seller') &&
      (step.subTab === 'overview' || step.subTab === 'post' || step.subTab === 'bookings' || step.subTab === 'profile')
    ) {
      setCustomerTab(step.subTab);
    } else if (
      step.view === 'operator' &&
      (step.subTab === 'offers' ||
        step.subTab === 'bookings' ||
        step.subTab === 'return' ||
        step.subTab === 'fleet' ||
        step.subTab === 'schedule' ||
        step.subTab === 'verify')
    ) {
      setOperatorTab(step.subTab);
    }
  }, []);

  const userTourKey = dbUser?.uid || dbUser?.id;
  const tour = useOnboardingTour({
    userKey: userTourKey,
    activeRole: dbUser?.role,
    isAuthenticatedAndEntered: Boolean(hasEnteredApp && dbUser),
    onNavigateForStep: handleNavigateForTourStep,
  });

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 0.08);
    }, 80);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const loadMarketplace = useCallback(async () => {
    try {
      const res = await fetch('/api/public/marketplace');
      const data = await res.json();
      if (res.ok) {
        setRoutes(data.routes || []);
        setCargoRequests(data.cargoRequests || []);
        setSampleShipments(data.sampleShipments || []);
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      console.error('Failed to load marketplace:', err);
    }
  }, []);

  useEffect(() => {
    loadMarketplace();
  }, [loadMarketplace]);

  const loadNotifications = useCallback(async () => {
    if (!dbUser) return;
    try {
      const res = await apiFetch('/api/notifications');
      setNotifications(res.notifications || []);
    } catch {
      // ignore
    }
  }, [apiFetch, dbUser]);

  useEffect(() => {
    if (!lastWsEvent || !dbUser) return;
    if (lastWsEvent.event === 'chat:message') {
      const msg = lastWsEvent.payload?.message;
      const convId = lastWsEvent.payload?.conversationId;
      if (msg && msg.senderId !== dbUser.id && view !== 'chat') {
        setLiveNotice({
          text: `New message: "${String(msg.body || '').slice(0, 72)}"`,
          conversationId: convId,
        });
      }
    } else if (lastWsEvent.event === 'notification:new') {
      const title = lastWsEvent.payload?.title;
      if (title) {
        setLiveNotice({
          text: title,
          conversationId: lastWsEvent.payload?.conversationId,
        });
      }
      if (notifOpen) {
        loadNotifications();
      }
    } else if (lastWsEvent.event === 'shipment:ping') {
      const s = lastWsEvent.payload?.shipment;
      if (s?.trackingNumber) {
        setLiveNotice({
          text: `Ping Update (${s.trackingNumber}): ${s.lastReportedCity} · ETA ${s.etaMinutes}m`,
        });
        loadMarketplace();
      }
    } else if (lastWsEvent.event === 'call:signal') {
      const payload = lastWsEvent.payload || {};
      if (payload.signalType === 'offer' && payload.fromUserId && payload.fromUserId !== dbUser.id) {
        setVideoCallTarget({
          userId: Number(payload.fromUserId),
          name: payload.callerName || 'Dobato Partner',
          roleLabel: payload.roleLabel || 'Caller',
          incomingOffer: payload.sdp,
        });
      }
    }
  }, [lastWsEvent, dbUser, view, notifOpen, loadNotifications, loadMarketplace]);

  const handleOpenChat = async (context: {
    vehicleRouteId?: number;
    cargoRequestId?: number;
    bookingId?: number;
  }) => {
    if (!dbUser) {
      setHasEnteredApp(false);
      return;
    }
    try {
      const res = await apiFetch('/api/conversations', {
        method: 'POST',
        body: JSON.stringify(context),
      });
      if (res.conversation?.id) {
        setActiveConversationId(res.conversation.id);
        setView('chat');
      }
    } catch (err: any) {
      setLiveNotice({ text: err.message || 'Could not open conversation.' });
    }
  };

  const handleOpenWorkspace = async () => {
    if (!dbUser) {
      setHasEnteredApp(false);
      return;
    }
    setView(dbUser.role);
  };

  const handleRoleSwitchView = async (targetRole: DobatoUserRole) => {
    if (!dbUser) {
      setHasEnteredApp(false);
      return;
    }
    if (dbUser.role !== targetRole) {
      await switchRole(targetRole);
    }
    setView(targetRole);
  };

  const roleSwitchTabs: Array<{ id: DobatoUserRole | 'chat'; label: string }> = [
    { id: 'seller', label: 'Seller' },
    { id: 'operator', label: 'Driver' },
    { id: 'customer', label: 'Customer' },
    { id: 'chat', label: 'Messages' },
  ];

  return (
    <div className="min-h-screen flex flex-col dobato-glass-canvas">
      <AnimatePresence mode="wait">
        {!hasEnteredApp ? (
          <motion.div
            key="role-entry-gate"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: EASE_OUT_IOS }}
            className="flex-1 flex flex-col"
          >
            <RoleEntryGate
              onEnterRole={(targetView) => {
                setView(targetView);
                setHasEnteredApp(true);
              }}
              onOpenHelp={() => setHelpOpen(true)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="main-app-shell"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_OUT_IOS }}
            className="flex-1 flex flex-col"
          >
            {/* Frosted-Glass Pine/Paper Top Bar */}
            <header className="sticky top-0 z-30 glass-header">
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
                <button
                  type="button"
                  onClick={() => setView('landing')}
                  aria-label="Dobato Home"
                  className="inline-flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6A7F4B] rounded-[2px]"
                >
                  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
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
                  <span className="font-masthead text-3xl tracking-wide text-[#1B2A1F] dark:text-[#EEF0E3]">
                    DOBATO
                  </span>
                </button>

                <nav className="hidden md:flex items-center gap-6 text-base font-semibold">
                  {[
                    {
                      id: 'overview',
                      label: 'Overview',
                      active: view === 'landing',
                      onClick: () => setView('landing'),
                    },
                    {
                      id: 'marketplace',
                      label: t.marketplace,
                      active: view === 'marketplace',
                      onClick: () => setView('marketplace'),
                    },
                    {
                      id: 'calculator',
                      label: t.calculator,
                      active: false,
                      onClick: () => {
                        setView('landing');
                        setTimeout(
                          () => document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' }),
                          80
                        );
                      },
                    },
                    {
                      id: 'workspace',
                      label: t.dashboard,
                      active: ['seller', 'operator', 'customer'].includes(view),
                      onClick: handleOpenWorkspace,
                    },
                  ].map((navItem) => (
                    <button
                      key={navItem.id}
                      type="button"
                      onClick={navItem.onClick}
                      className={`relative py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        navItem.active
                          ? 'text-[#1B2A1F] dark:text-[#EEF0E3]'
                          : 'text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]'
                      }`}
                    >
                      <span>{navItem.label}</span>
                      {navItem.active && (
                        <motion.span
                          layoutId="header-nav-underline"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#3E5530] dark:bg-[#D3DB9E]"
                        />
                      )}
                    </button>
                  ))}
                </nav>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setVideoCallTarget({
                        userId: 2,
                        name: 'Dorje',
                        partnerName: 'Dorje',
                        callerName: 'Yujash Pradhan',
                        roleLabel: 'Live Phone Call',
                      })
                    }
                    className="h-9 px-3 rounded-[2px] border border-[#3E5530]/40 bg-[#3E5530] text-[#EEF0E3] hover:bg-[#22332A] text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    title="Open animated virtual phone call between Dorje and Yujash Pradhan"
                  >
                    <Video className="w-4 h-4 text-[#D3DB9E]" />
                    <span className="hidden lg:inline">Phone Call</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    className="h-9 px-3 rounded-[2px] border border-[#1B2A1F]/22 dark:border-[#EEF0E3]/28 bg-[#E2E7D3] dark:bg-[#22332A] text-[#1B2A1F] dark:text-[#EEF0E3] text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-4 h-4 text-[#D3DB9E]" />
                        <span className="hidden sm:inline">Light</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-4 h-4 text-[#3E5530]" />
                        <span className="hidden sm:inline">Dark</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setHelpOpen(true)}
                    className="h-9 px-3 rounded-[2px] border border-[#1B2A1F]/22 dark:border-[#EEF0E3]/28 bg-[#22332A] text-[#EEF0E3] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <HelpCircle className="w-4 h-4 text-[#D3DB9E]" />
                    <span>Help</span>
                  </button>

                  {dbUser ? (
                    <button
                      type="button"
                      onClick={handleOpenWorkspace}
                      className="btn-framed-primary py-1.5 px-4 text-sm whitespace-nowrap shrink-0"
                    >
                      {t.dashboard}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => setHasEnteredApp(false)}
                      className="btn-framed-primary py-1.5 px-4 text-sm whitespace-nowrap shrink-0"
                    >
                      {t.signIn}
                    </button>
                  )}
                </div>
              </div>
            </header>

            {/* 3-Role Switcher Toolbar (NO Admin) */}
            {(dbUser || authError) && (
              <div className="glass-panel-subtle border-x-0 border-t-0 relative z-20">
                <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  {dbUser ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-sm text-[#47584A] dark:text-[#C8D3B3]">
                          <strong className="text-[#1B2A1F] dark:text-[#EEF0E3] font-semibold">
                            {dbUser.fullName}
                          </strong>{' '}
                          ·{' '}
                          <span className="tabular-nums text-[#3E5530] dark:text-[#D3DB9E] font-bold">
                            NPR {dbUser.rewardBalanceNpr ?? 500}
                          </span>
                        </span>
                        <span aria-hidden="true" className="opacity-30">
                          |
                        </span>
                        <div className="glass-segmented flex items-center gap-1 p-1">
                          {roleSwitchTabs.map((item) => {
                            const isActive = view === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  if (item.id === 'chat') {
                                    setActiveConversationId(null);
                                    setView('chat');
                                  } else {
                                    handleRoleSwitchView(item.id);
                                  }
                                }}
                                className={`relative px-3.5 py-1.5 text-sm font-semibold rounded-[2px] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                                  isActive
                                    ? 'text-[#EEF0E3] dark:text-[#1B2A1F] font-bold'
                                    : 'text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]'
                                }`}
                              >
                                {isActive && (
                                  <motion.span
                                    layoutId="workspace-role-pill"
                                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                                    className="absolute inset-0 rounded-[2px] bg-[#22332A] dark:bg-[#D3DB9E]"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="relative z-10 inline-flex items-center gap-1.5">
                                  {item.id === 'chat' && <MessageSquare className="w-3.5 h-3.5" />}
                                  <span>{item.label}</span>
                                  {item.id === 'chat' && unreadMessagesCount > 0 && (
                                    <span className="tabular-nums text-xs font-bold">
                                      ({unreadMessagesCount})
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 relative text-sm">
                        <button
                          type="button"
                          onClick={() => setLang(lang === 'en' ? 'ne' : 'en')}
                          className="font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#3E5530] dark:hover:text-[#D3DB9E]"
                        >
                          {lang === 'en' ? 'नेपाली' : 'English'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = !notifOpen;
                            setNotifOpen(next);
                            if (next) {
                              await loadNotifications();
                              await refreshProfile();
                            }
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#3E5530] dark:hover:text-[#D3DB9E]"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span className="tabular-nums">{unreadNotificationsCount}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettingsOpen(true)}
                          className="inline-flex items-center gap-1 font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#3E5530] dark:hover:text-[#D3DB9E]"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>Settings</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setHasEnteredApp(false)}
                          className="font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]"
                        >
                          Role Menu
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await logout();
                            setView('landing');
                            setHasEnteredApp(false);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-red-600 dark:hover:text-red-400"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>

                        <AnimatePresence>
                          {notifOpen && (
                            <motion.div
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 4 }}
                              transition={{ duration: 0.16, ease: EASE_OUT_IOS }}
                              className="glass-popover absolute right-0 top-9 z-40 w-80 p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between pb-2 border-b border-[#1B2A1F]/16 dark:border-[#EEF0E3]/18">
                                <span className="text-xs font-bold">Notifications</span>
                                <button
                                  type="button"
                                  onClick={() => setNotifOpen(false)}
                                  className="text-[11px] font-semibold text-[#47584A] dark:text-[#C8D3B3]"
                                >
                                  Close
                                </button>
                              </div>
                              {notifications.length === 0 ? (
                                <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] py-3 text-center">
                                  No notifications yet.
                                </p>
                              ) : (
                                <div className="max-h-64 overflow-y-auto divide-y divide-[#1B2A1F]/12 dark:divide-[#EEF0E3]/12">
                                  {notifications.map((n) => (
                                    <div key={n.id} className="py-2 text-xs">
                                      <div className="font-semibold">{n.title}</div>
                                      <div className="text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                                        {n.message}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </>
                  ) : (
                    authError && <div className="text-xs text-red-600 dark:text-red-300 font-semibold">{authError}</div>
                  )}
                </div>
              </div>
            )}

            <AnimatePresence>
              {liveNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="bg-[#22332A] text-[#EEF0E3] border-b border-[#D3DB9E]/30"
                >
                  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-[#D3DB9E]">{liveNotice.text}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      {liveNotice.conversationId && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConversationId(liveNotice.conversationId!);
                            setView('chat');
                            setLiveNotice(null);
                          }}
                          className="font-semibold text-[#EEF0E3] underline"
                        >
                          Open Chat
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLiveNotice(null)}
                        className="text-[#C8D3B3] hover:text-[#EEF0E3]"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <main className="flex-1">
              <GlassViewTransition viewKey={view}>
                {view === 'landing' && (
                  <LandingView
                    routes={routes}
                    stats={stats}
                    onNavigate={setView}
                    elapsedSec={elapsedSec}
                    isPlaying={isPlaying}
                    onTogglePlay={() => setIsPlaying((p) => !p)}
                    speedMultiplier={speedMultiplier}
                    onToggleSpeed={() => setSpeedMultiplier((s) => (s === 1 ? 2.5 : 1))}
                    activeTripId={activeTripId}
                    onSelectTrip={setActiveTripId}
                    onOpenHelp={() => setHelpOpen(true)}
                  />
                )}
                {view === 'marketplace' && (
                  <MarketplaceView
                    routes={routes}
                    cargoRequests={cargoRequests}
                    sampleShipments={sampleShipments}
                    onRefresh={loadMarketplace}
                    onNavigate={setView}
                    onOpenChat={handleOpenChat}
                    onStartVideoCall={setVideoCallTarget}
                    onOpenHelp={() => setHelpOpen(true)}
                    elapsedSec={elapsedSec}
                    isPlaying={isPlaying}
                    onTogglePlay={() => setIsPlaying((p) => !p)}
                    speedMultiplier={speedMultiplier}
                    onToggleSpeed={() => setSpeedMultiplier((s) => (s === 1 ? 2.5 : 1))}
                    activeTab={marketplaceTab}
                    onTabChange={setMarketplaceTab}
                  />
                )}
                {(view === 'seller' || view === 'customer') && dbUser && (
                  <CustomerDashboard
                    roleMode={view}
                    onGlobalRefresh={loadMarketplace}
                    onOpenChat={handleOpenChat}
                    onStartVideoCall={setVideoCallTarget}
                    activeTab={customerTab}
                    onTabChange={setCustomerTab}
                    onRestartTutorial={() => tour.restartTour(dbUser.role)}
                    elapsedSec={elapsedSec}
                    isPlaying={isPlaying}
                    onTogglePlay={() => setIsPlaying((p) => !p)}
                    speedMultiplier={speedMultiplier}
                    onToggleSpeed={() => setSpeedMultiplier((s) => (s === 1 ? 2.5 : 1))}
                  />
                )}
                {view === 'operator' && dbUser && (
                  <OperatorDashboard
                    onGlobalRefresh={loadMarketplace}
                    onOpenChat={handleOpenChat}
                    onStartVideoCall={setVideoCallTarget}
                    onOpenHelp={() => setHelpOpen(true)}
                    activeTab={operatorTab}
                    onTabChange={setOperatorTab}
                    onRestartTutorial={() => tour.restartTour('operator')}
                  />
                )}
                {view === 'chat' && dbUser && (
                  <ChatPanel
                    initialConversationId={activeConversationId}
                    onStartVideoCall={setVideoCallTarget}
                  />
                )}
              </GlassViewTransition>
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      <HelpSupportModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        userKey={userTourKey}
        activeRole={dbUser?.role}
        onRestartTour={(role) => tour.restartTour(role)}
        onResetAllTours={tour.resetAllTours}
      />
      <OnboardingTour
        open={tour.isOpen}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={tour.steps.length}
        onNext={tour.nextStep}
        onPrev={tour.prevStep}
        onSkip={tour.skipTour}
      />
      <VideoCallModal target={videoCallTarget} onClose={() => setVideoCallTarget(null)} />
    </div>
  );
};

export default function App() {
  const content = (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <DobatoShell />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return content;
  }

  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={['marker']} language="en" region="NP">
      {content}
    </APIProvider>
  );
}
