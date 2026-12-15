import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Compass,
  Gift,
  KeyRound,
  MessageSquare,
  Navigation,
  PackagePlus,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Star,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { estimateTransportPrice, RouteCandidate } from '../shared/matchingEngine';
import {
  ANTI_RIPENER_OPTIONS,
  BOOKING_STATUS_LABELS,
  CARGO_CATEGORIES,
  formatDualDate,
  formatNpr,
  RIPENESS_OPTIONS,
} from '../shared/nepalData';
import {
  NEPAL_MAP_SEGMENTS,
  NEPAL_MAP_STOPS,
  resolveRouteStopIds,
  TrackedTrip,
} from '../shared/routeTracking';
import { CitySelect } from './CitySelect';
import { LiveTruckMap } from './LiveTruckMap';
import { NepalRouteMap } from './NepalRouteMap';
import { GlassModal, GlassSegmentedTabs, GlassViewTransition } from './GlassUI';
import { VideoCallTarget } from './VideoCallModal';

interface CustomerDashboardProps {
  roleMode: 'seller' | 'customer';
  onGlobalRefresh: () => Promise<void>;
  onOpenChat: (context: { vehicleRouteId?: number; cargoRequestId?: number; bookingId?: number }) => Promise<void>;
  onStartVideoCall: (target: VideoCallTarget) => void;
  activeTab?: 'overview' | 'post' | 'bookings' | 'profile';
  onTabChange?: (tab: 'overview' | 'post' | 'bookings' | 'profile') => void;
  onRestartTutorial?: () => void;
  elapsedSec?: number;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  speedMultiplier?: number;
  onToggleSpeed?: () => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  roleMode,
  onGlobalRefresh,
  onOpenChat,
  onStartVideoCall,
  activeTab: controlledTab,
  onTabChange,
  onRestartTutorial,
  elapsedSec: externalElapsedSec,
  isPlaying: externalIsPlaying,
  onTogglePlay: externalTogglePlay,
  speedMultiplier: externalSpeed,
  onToggleSpeed: externalToggleSpeed,
}) => {
  const { dbUser, profile, lang, apiFetch, refreshProfile } = useAuth();

  const [internalTab, setInternalTab] = useState<'overview' | 'post' | 'bookings' | 'profile'>('overview');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: 'overview' | 'post' | 'bookings' | 'profile') => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [liveTrackBooking, setLiveTrackBooking] = useState<any | null>(null);
  const [localElapsedSec, setLocalElapsedSec] = useState(0);
  const [localPlaying, setLocalPlaying] = useState(true);
  const [localSpeed, setLocalSpeed] = useState(1);

  const elapsedSec = externalElapsedSec ?? localElapsedSec;
  const isPlaying = externalIsPlaying ?? localPlaying;
  const speedMultiplier = externalSpeed ?? localSpeed;
  const handleTogglePlay = externalTogglePlay ?? (() => setLocalPlaying((p) => !p));
  const handleToggleSpeed = externalToggleSpeed ?? (() => setLocalSpeed((s) => (s === 1 ? 2.5 : 1)));

  useEffect(() => {
    if (externalElapsedSec !== undefined || !localPlaying) return;
    const id = window.setInterval(() => {
      setLocalElapsedSec((prev) => prev + 0.08);
    }, 80);
    return () => window.clearInterval(id);
  }, [externalElapsedSec, localPlaying]);

  // AI Simplify Produce Quick-Fill
  const [aiRawText, setAiRawText] = useState('');
  const [aiSimplifying, setAiSimplifying] = useState(false);

  // Produce / Order Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('fruits_vegetables');
  const [pickupCity, setPickupCity] = useState('Pokhara');
  const [deliveryCity, setDeliveryCity] = useState('Kathmandu');
  const [weightKg, setWeightKg] = useState(800);
  const [unitPricePerKgNpr, setUnitPricePerKgNpr] = useState(145);
  const [ripenessPeriod, setRipenessPeriod] = useState('optimal_2_4_days');
  const [coldStorageAvailable, setColdStorageAvailable] = useState(true);
  const [antiRipenerStatus, setAntiRipenerStatus] = useState('chemical_free');
  const [pickupDate, setPickupDate] = useState('2026-12-08');
  const [deliveryDeadline, setDeliveryDeadline] = useState('2026-12-09');
  const [budgetNpr, setBudgetNpr] = useState(12500);
  const [isFragile, setIsFragile] = useState(false);
  const [isPerishable, setIsPerishable] = useState(true);
  const [requiresRefrigeration, setRequiresRefrigeration] = useState(true);
  const [specialHandling, setSpecialHandling] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [posting, setPosting] = useState(false);

  // Booking modal
  const [bookingDraft, setBookingDraft] = useState<{
    cargo: any;
    route: RouteCandidate;
    match: any;
  } | null>(null);
  const [bookedWeightKg, setBookedWeightKg] = useState(800);
  const [offerNpr, setOfferNpr] = useState(12000);
  const [bookingNotes, setBookingNotes] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Negotiation / Review / Referral
  const [counterPriceByBooking, setCounterPriceByBooking] = useState<Record<number, number>>({});
  const [reviewDraft, setReviewDraft] = useState<{
    bookingId: number;
    targetRole: 'seller' | 'operator';
    rating: number;
    comment: string;
  } | null>(null);
  const [referralInput, setReferralInput] = useState('DOBATO500');
  const [claimingReferral, setClaimingReferral] = useState(false);

  // Profile
  const [fullName, setFullName] = useState(dbUser?.fullName || '');
  const [phone, setPhone] = useState(dbUser?.phone || '');
  const [businessName, setBusinessName] = useState(profile?.businessName || '');
  const [city, setCity] = useState(profile?.city || 'Pokhara');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = roleMode === 'seller' ? '/api/seller/dashboard' : '/api/customer/dashboard';
      const res = await apiFetch(endpoint);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, roleMode]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (dbUser) {
      setFullName(dbUser.fullName || '');
      setPhone(dbUser.phone || '');
    }
    if (profile) {
      setBusinessName(profile.businessName || '');
      setCity(profile.city || 'Pokhara');
    }
  }, [dbUser, profile]);

  const estimatedFreight = useMemo(
    () =>
      estimateTransportPrice({
        originCity: pickupCity,
        destinationCity: deliveryCity,
        weightKg,
        vehicleType: requiresRefrigeration ? 'refrigerated' : 'medium_truck',
      }),
    [pickupCity, deliveryCity, weightKg, requiresRefrigeration]
  );

  const handleAiSimplifyProduce = async () => {
    if (aiRawText.trim().length < 4) return;
    setAiSimplifying(true);
    setError('');
    try {
      const res = await apiFetch('/api/ai/simplify-produce', {
        method: 'POST',
        body: JSON.stringify({ prompt: aiRawText.trim() }),
      });
      const parsed = res?.structured || res || {};
      if (parsed.title) setTitle(parsed.title);
      if (parsed.pickupCity) setPickupCity(parsed.pickupCity);
      if (parsed.deliveryCity) setDeliveryCity(parsed.deliveryCity);
      if (parsed.weightKg) setWeightKg(Number(parsed.weightKg));
      if (parsed.ripenessPeriod) setRipenessPeriod(parsed.ripenessPeriod);
      if (typeof parsed.coldStorageAvailable === 'boolean') {
        setColdStorageAvailable(parsed.coldStorageAvailable);
        setRequiresRefrigeration(parsed.coldStorageAvailable);
      }
      if (parsed.antiRipenerStatus) setAntiRipenerStatus(parsed.antiRipenerStatus);
      if (parsed.unitPricePerKgNpr) setUnitPricePerKgNpr(Number(parsed.unitPricePerKgNpr));
      if (parsed.budgetNpr) setBudgetNpr(Number(parsed.budgetNpr));
      setBanner('AI filled your produce details cleanly.');
    } catch (err: any) {
      setError(err?.message || 'AI quick-fill unavailable.');
    } finally {
      setAiSimplifying(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1500000) {
      setError('Photo must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePostProduce = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    setError('');
    setBanner('');
    try {
      await apiFetch(roleMode === 'seller' ? '/api/seller/produce' : '/api/customer/cargo', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          pickupCity,
          deliveryCity,
          weightKg,
          unitPricePerKgNpr,
          ripenessPeriod,
          coldStorageAvailable,
          antiRipenerStatus,
          pickupDate,
          deliveryDeadline,
          budgetNpr,
          isFragile,
          isPerishable,
          requiresRefrigeration,
          specialHandling,
          imageUrl: imageUrl || undefined,
        }),
      });
      setBanner('Produce listing published and matched with returning trucks.');
      setTitle('');
      setTab('overview');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingDraft) return;
    setSubmittingBooking(true);
    setError('');
    try {
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          cargoRequestId: bookingDraft.cargo.id,
          vehicleRouteId: bookingDraft.route.id,
          bookedWeightKg,
          customerOfferNpr: offerNpr,
          gateway: 'cash_on_delivery',
          notes: bookingNotes,
        }),
      });
      setBookingDraft(null);
      setBanner('Request sent. Share the 4-digit handover code at pickup.');
      setTab('bookings');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleNegotiate = async (bookingId: number, action: 'accept' | 'counter' | 'reject') => {
    setError('');
    try {
      await apiFetch(`/api/bookings/${bookingId}/negotiate`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          proposedPriceNpr: counterPriceByBooking[bookingId],
        }),
      });
      setBanner(`Order updated (${action}).`);
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleClaimReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimingReferral(true);
    setError('');
    try {
      const res = await apiFetch('/api/referrals/claim', {
        method: 'POST',
        body: JSON.stringify({ referralCode: referralInput.trim() }),
      });
      setBanner(`Referral applied! +NPR ${res.bonusNpr} credited to your wallet.`);
      await refreshProfile();
    } catch (err: any) {
      setError(err?.message || 'Unable to apply referral code.');
    } finally {
      setClaimingReferral(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewDraft) return;
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(reviewDraft),
      });
      setReviewDraft(null);
      setBanner('Thank you! Your review has been published.');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          profileType: roleMode === 'seller' ? 'farmer' : 'business',
          businessName,
          city,
          district: city,
        }),
      });
      await refreshProfile();
      setBanner('Profile saved.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const isSeller = roleMode === 'seller';

  const buildBookingTrackedTrip = (b: any): TrackedTrip => {
    const stopIds = resolveRouteStopIds(b.cargo?.pickupCity || 'Pokhara', b.cargo?.deliveryCity || 'Kathmandu');
    const stageMap: Record<string, TrackedTrip['stage']> = {
      pending: 'Booked',
      negotiating: 'Booked',
      confirmed: 'Booked',
      picked_up: 'Picked Up',
      in_transit: 'In Transit',
      delivered: 'Delivered',
    };
    const shipmentStatus = b.shipment?.currentStatus;
    const mappedStage =
      (shipmentStatus && stageMap[shipmentStatus]) || stageMap[b.status] || 'In Transit';

    return {
      id: `booking-truck-${b.id}`,
      label: `${b.cargo?.title || 'Produce'} · ${b.cargo?.pickupCity} → ${b.cargo?.deliveryCity}`,
      plateNumber: b.operatorPlate || b.vehicle?.registrationNumber || 'BA 2 KHA 4512',
      driverName: b.operatorName || 'Dorje',
      routeStops: stopIds,
      estimatedTransitMinutes: b.shipment?.etaMinutes || stopIds.length * 140,
      estimatedArrivalLabel: b.shipment?.estimatedDeliveryAt || '16:30',
      approvalStatus: b.hygieneVerified ? 'Approved' : 'Pending Approval',
      approvalSummary: b.shipment?.lastReportedCity
        ? `Last ping: ${b.shipment.lastReportedCity}`
        : `${b.cargo?.pickupCity} → ${b.cargo?.deliveryCity}`,
      stage: mappedStage,
    };
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-canopy has-grain p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 border border-[#EEF0E3]/25">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D3DB9E]">
            {isSeller ? 'Seller Hub' : 'Customer Hub'}
          </div>
          <h1 className="font-masthead text-4xl sm:text-5xl text-[#EEF0E3] mt-1">
            {profile?.businessName || dbUser?.fullName || (isSeller ? 'Seller Console' : 'Customer Orders')}
          </h1>
        </div>
        <GlassSegmentedTabs
          layoutId="workspace-subtab"
          activeId={tab}
          onChange={setTab}
          items={[
            { id: 'overview', label: isSeller ? 'My Produce' : 'Requests' },
            { id: 'post', label: isSeller ? 'Post Offer' : 'New Order' },
            { id: 'bookings', label: isSeller ? 'Orders & Tracking' : 'Live Tracking' },
            { id: 'profile', label: 'Profile' },
          ]}
        />
      </div>

      {error && (
        <div className="p-4 rounded-[4px] bg-red-600/15 dark:bg-red-950/65 border border-red-500/40 text-sm font-semibold text-red-700 dark:text-red-200">
          {error}
        </div>
      )}
      {banner && (
        <div className="p-4 rounded-[4px] bg-[#3E5530]/20 dark:bg-[#22332A] border border-[#3E5530]/40 dark:border-[#A7BB8B]/45 text-sm font-semibold text-[#1B2A1F] dark:text-[#D3DB9E]">
          {banner}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-paper rounded-[4px] p-5">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">Wallet</div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#6B4A2F] dark:text-[#D3DB9E] tabular-nums">
            {formatNpr(dbUser?.rewardBalanceNpr ?? 500)}
          </div>
        </div>
        <div className="surface-paper rounded-[4px] p-5">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">Open Lots</div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
            {data?.metrics?.activeCargoCount ?? 0}
          </div>
        </div>
        <div className="surface-paper rounded-[4px] p-5">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">Active Trips</div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
            {data?.metrics?.activeBookingsCount ?? 0}
          </div>
        </div>
        <div className="surface-paper rounded-[4px] p-5">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">
            {isSeller ? 'Rating' : 'Delivered'}
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
            {isSeller ? `${(dbUser?.ratingAvg ?? 4.9).toFixed(1)} ★` : data?.metrics?.completedCount ?? 0}
          </div>
        </div>
      </div>

      {loading && !data ? (
        <div className="surface-paper rounded-[4px] p-10 text-center text-base font-medium text-[#47584A] dark:text-[#C8D3B3]">
          Loading workspace...
        </div>
      ) : (
        <GlassViewTransition viewKey={tab}>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-2xl sm:text-3xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                  {isSeller ? 'Published Offers' : 'Active Requests'}
                </h2>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setTab('post')}
                  className="btn-framed-primary py-2.5 px-5 text-sm whitespace-nowrap shrink-0"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>{isSeller ? 'Post Produce Offer' : 'Post Request'}</span>
                </motion.button>
              </div>

              {data?.cargoRequests?.length === 0 ? (
                <div
                  data-tour={isSeller ? 'seller-overview-list' : 'customer-overview-matches'}
                  className="surface-paper rounded-[4px] p-10 text-center"
                >
                  <Truck className="w-8 h-8 text-[#47584A] dark:text-[#C8D3B3] mx-auto mb-3" />
                  <h3 className="font-editorial text-lg text-[#1B2A1F] dark:text-[#EEF0E3]">No listings yet</h3>
                  <button
                    type="button"
                    onClick={() => setTab('post')}
                    className="mt-4 btn-framed-primary py-2 px-4 text-xs"
                  >
                    {isSeller ? 'Publish Produce' : 'Create Request'}
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {data.cargoRequests.map((cargo: any, idx: number) => {
                    const pDual = formatDualDate(cargo.pickupDate, lang);
                    const ripeness = RIPENESS_OPTIONS.find((r) => r.value === cargo.ripenessPeriod)?.label;
                    const antiRipener = ANTI_RIPENER_OPTIONS.find((a) => a.value === cargo.antiRipenerStatus)?.label;

                    return (
                      <div
                        key={cargo.id}
                        data-tour={idx === 0 ? (isSeller ? 'seller-overview-list' : 'customer-overview-matches') : undefined}
                        className="surface-paper rounded-[4px] p-6 space-y-5"
                      >
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#47584A] dark:text-[#C8D3B3]">
                              <span className="font-mono font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
                                {cargo.weightKg.toLocaleString()} kg
                              </span>
                              <span>·</span>
                              <span className="uppercase font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                                {cargo.status}
                              </span>
                              {cargo.coldStorageAvailable && (
                                <span className="inline-flex items-center gap-1 text-[#3E5530] dark:text-[#A7BB8B] font-semibold">
                                  <Snowflake className="w-3 h-3" /> Cold Storage
                                </span>
                              )}
                            </div>
                            <h3 className="font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                              {cargo.title}
                            </h3>
                            <div className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                              {cargo.pickupCity} → {cargo.deliveryCity} · {pDual.ad} ·{' '}
                              <span className="font-mono font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
                                {formatNpr(cargo.budgetNpr)}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-3 text-[11px] pt-1">
                              {ripeness && (
                                <span className="text-[#6B4A2F] dark:text-[#D3DB9E] font-semibold">{ripeness}</span>
                              )}
                              {antiRipener && (
                                <span className="text-[#3E5530] dark:text-[#A7BB8B] font-semibold">{antiRipener}</span>
                              )}
                            </div>
                          </div>
                          {cargo.images?.[0]?.imageUrl && (
                            <img
                              src={cargo.images[0].imageUrl}
                              alt={cargo.title}
                              referrerPolicy="no-referrer"
                              className="w-24 h-20 rounded-[3px] object-cover border border-[#1B2A1F]/16 dark:border-[#EEF0E3]/16 shrink-0"
                            />
                          )}
                        </div>

                        {cargo.status === 'open' || cargo.status === 'matched' ? (
                          <div>
                            <div className="text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-3">
                              Compatible Returning Trucks ({cargo.matches?.length || 0})
                            </div>
                            {cargo.matches?.length > 0 ? (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {cargo.matches.map(({ route, match }: { route: RouteCandidate; match: any }) => (
                                  <div
                                    key={route.id}
                                    className="glass-panel-subtle p-4 rounded-[3px] flex flex-col justify-between gap-3"
                                  >
                                    <div>
                                      <div className="flex items-start justify-between gap-2">
                                        <div>
                                          <div className="text-sm font-bold text-[#1B2A1F] dark:text-[#EEF0E3]">
                                            {route.vehicle.makeModel}
                                          </div>
                                          <div className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                                            <span className="font-mono font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                                              {route.vehicle.registrationNumber}
                                            </span>{' '}
                                            · {route.company?.companyName}
                                          </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                          <div className="font-mono text-base font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                                            {match.score}% Match
                                          </div>
                                          <div className="font-mono text-xs font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
                                            {formatNpr(match.estimatedPriceNpr)}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="mt-2 text-xs font-mono text-[#47584A] dark:text-[#C8D3B3]">
                                        Open: {route.availableReturnCapacityKg.toLocaleString()} kg ·{' '}
                                        {route.returnOriginCity} → {route.returnDestinationCity}
                                      </div>
                                    </div>

                                    <div className="pt-2 border-t border-[#1B2A1F]/14 dark:border-[#EEF0E3]/14 flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        {(!dbUser || dbUser.id !== route.operatorId) && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => onOpenChat({ vehicleRouteId: route.id })}
                                              className="glass-input px-2.5 py-1.5 text-[#1B2A1F] dark:text-[#EEF0E3] text-xs font-semibold rounded-[2px] inline-flex items-center gap-1"
                                            >
                                              <MessageSquare className="w-3.5 h-3.5 text-[#3E5530] dark:text-[#D3DB9E]" />
                                              <span>Text</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onStartVideoCall({
                                                  userId: route.operatorId,
                                                  name: route.company?.companyName || 'Driver',
                                                  roleLabel: 'Operator',
                                                })
                                              }
                                              className="glass-input px-2.5 py-1.5 text-[#1B2A1F] dark:text-[#EEF0E3] text-xs font-semibold rounded-[2px] inline-flex items-center gap-1"
                                            >
                                              <Video className="w-3.5 h-3.5 text-[#3E5530] dark:text-[#D3DB9E]" />
                                              <span>Call</span>
                                            </button>
                                          </>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setBookingDraft({ cargo, route, match });
                                          setBookedWeightKg(Math.min(cargo.weightKg, route.availableReturnCapacityKg));
                                          setOfferNpr(match.estimatedPriceNpr || cargo.budgetNpr);
                                        }}
                                        className="btn-framed-primary py-1.5 px-3.5 text-xs"
                                      >
                                        Book Truck
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                                No matching return trucks right now.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                            Status:{' '}
                            <span className="font-bold uppercase text-[#3E5530] dark:text-[#D3DB9E]">
                              {cargo.status}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'post' && (
            <form onSubmit={handlePostProduce} className="surface-paper rounded-[4px] p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                <h2 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                  {isSeller ? 'Publish Produce Lot' : 'Post Produce Order / Freight Request'}
                </h2>
              </div>

              {/* AI Simplify Produce Input */}
              <div data-tour="seller-ai-quickfill" className="surface-forest p-4 rounded-[3px] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#D3DB9E]">
                  <Sparkles className="w-4 h-4" />
                  <span>AI Quick-Fill</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={aiRawText}
                    onChange={(e) => setAiRawText(e.target.value)}
                    placeholder="e.g., 700 kg fresh Mustang apples Pokhara to Kathmandu organic cold storage NPR 140/kg"
                    className="flex-1 min-w-[220px] px-3.5 py-2 rounded-[3px] text-xs bg-[#111A14] border border-[#EEF0E3]/25 text-[#EEF0E3] placeholder:text-[#C8D3B3]/60 focus:outline-none focus:border-[#D3DB9E]"
                  />
                  <button
                    type="button"
                    disabled={aiSimplifying || aiRawText.trim().length < 4}
                    onClick={handleAiSimplifyProduce}
                    className="btn-framed-light py-2 px-4 text-xs disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiSimplifying ? 'Extracting...' : 'Auto-Fill Fields'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Produce / Lot Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Mustang Organic Red Apples"
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
                  >
                    {CARGO_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label} ({c.labelNe})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div data-tour="customer-delivery-fields" className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CitySelect label="Pickup City" value={pickupCity} onChange={setPickupCity} />
                <CitySelect label="Delivery City" value={deliveryCity} onChange={setDeliveryCity} />
              </div>

              {/* Produce Quality Tags: Ripeness Period, Anti-Ripener Status, Cold Storage */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Fruit Ripeness Period
                  </label>
                  <select
                    value={ripenessPeriod}
                    onChange={(e) => setRipenessPeriod(e.target.value)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
                  >
                    {RIPENESS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Anti-Ripener / Chemical Usage
                  </label>
                  <select
                    value={antiRipenerStatus}
                    onChange={(e) => setAntiRipenerStatus(e.target.value)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
                  >
                    {ANTI_RIPENER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="glass-input px-3.5 py-2.5 rounded-[3px] flex items-center justify-between cursor-pointer min-h-[42px]">
                    <span className="text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E] inline-flex items-center gap-1.5">
                      <Snowflake className="w-4 h-4" />
                      Cold Storage Available
                    </span>
                    <input
                      type="checkbox"
                      checked={coldStorageAvailable}
                      onChange={(e) => {
                        setColdStorageAvailable(e.target.checked);
                        setRequiresRefrigeration(e.target.checked);
                      }}
                      className="rounded-[2px] border-[#1B2A1F]/25 dark:border-[#EEF0E3]/25 accent-[#3E5530]"
                    />
                  </label>
                </div>
              </div>

              <div data-tour="seller-pricing-inventory" className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    value={weightKg}
                    onChange={(e) => setWeightKg(Number(e.target.value) || 10)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Price (NPR/kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    value={unitPricePerKgNpr}
                    onChange={(e) => setUnitPricePerKgNpr(Number(e.target.value) || 50)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Pickup Date
                  </label>
                  <input
                    type="date"
                    required
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Freight Budget · Est. {formatNpr(estimatedFreight.estimatedNpr)}
                  </label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={budgetNpr}
                    onChange={(e) => setBudgetNpr(Number(e.target.value) || 500)}
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Handling Notes
                  </label>
                  <input
                    type="text"
                    value={specialHandling}
                    onChange={(e) => setSpecialHandling(e.target.value)}
                    placeholder="Crates, stacking or gate timing..."
                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                    Produce Photo (Optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="block w-full text-xs text-[#47584A] dark:text-[#C8D3B3] file:mr-3 file:py-2 file:px-3 file:rounded-[2px] file:border file:border-[#1B2A1F]/22 dark:file:border-[#EEF0E3]/25 file:bg-[#22332A] file:text-xs file:font-semibold file:text-[#EEF0E3]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                <button
                  type="button"
                  onClick={() => setTab('overview')}
                  className="px-4 py-2 text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]"
                >
                  Cancel
                </button>
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  disabled={posting}
                  className="btn-framed-primary py-2.5 px-6 text-sm disabled:opacity-60"
                >
                  {posting ? 'Publishing...' : 'Publish & Match Trucks'}
                </motion.button>
              </div>
            </form>
          )}

          {tab === 'bookings' && (
            <div className="space-y-6">
              {data?.bookings?.length === 0 ? (
                <div
                  data-tour={isSeller ? 'seller-pickup-otp' : 'customer-tracking-otp'}
                  className="surface-paper rounded-[4px] p-12 text-center text-base font-medium text-[#47584A] dark:text-[#C8D3B3]"
                >
                  No active trips yet.
                </div>
              ) : (
                data.bookings.map((b: any, idx: number) => {
                  const statusLabel = BOOKING_STATUS_LABELS[b.status]?.[lang] || b.status;
                  const bookingTrip = buildBookingTrackedTrip(b);
                  return (
                    <div key={b.id} className="surface-paper rounded-[4px] p-6 space-y-5">
                      <div
                        data-tour={idx === 0 ? (isSeller ? 'seller-pickup-otp' : 'customer-tracking-otp') : undefined}
                        className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15"
                      >
                        <div>
                          <div className="text-sm text-[#47584A] dark:text-[#C8D3B3] font-medium">
                            <span className="font-mono font-bold text-[#1B2A1F] dark:text-[#EEF0E3]">
                              {b.bookingCode}
                            </span>
                            <span> · </span>
                            <span className="tabular-nums">{b.bookedWeightKg.toLocaleString()} kg</span>
                            <span> · </span>
                            <span className="font-bold text-[#3E5530] dark:text-[#D3DB9E]">{statusLabel}</span>
                          </div>
                          <h3 className="mt-1 font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                            {b.cargo.title} ({b.cargo.pickupCity} → {b.cargo.deliveryCity})
                          </h3>
                          <div className="text-sm text-[#47584A] dark:text-[#C8D3B3] mt-1">
                            Truck: {b.vehicle.makeModel} ({b.operatorPlate || b.vehicle.registrationNumber}) · Driver:{' '}
                            <strong className="text-[#1B2A1F] dark:text-[#EEF0E3]">{b.operatorName}</strong>
                          </div>
                        </div>

                        <div className="text-right space-y-2">
                          <div className="font-mono text-2xl font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
                            {formatNpr(b.agreedPriceNpr)}
                          </div>
                          {isSeller && b.pickupOtp && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#6B4A2F] border border-[#D3DB9E]/45 text-sm font-mono font-bold text-[#EEF0E3]">
                              <KeyRound className="w-4 h-4 text-[#D3DB9E]" />
                              <span>Pickup Code: {b.pickupOtp}</span>
                            </div>
                          )}
                          {!isSeller && b.deliveryOtp && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#22332A] border border-[#D3DB9E]/45 text-sm font-mono font-bold text-[#D3DB9E]">
                              <KeyRound className="w-4 h-4" />
                              <span>Delivery Code: {b.deliveryOtp}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Hygiene + Live Truck Action Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                        {b.hygieneVerified ? (
                          <span className="px-3.5 py-2 rounded-[2px] bg-[#3E5530]/15 dark:bg-[#22332A] border border-[#3E5530]/35 dark:border-[#A7BB8B]/35 text-[#3E5530] dark:text-[#D3DB9E] font-semibold inline-flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4" />
                            <span>Hygiene Verified</span>
                          </span>
                        ) : (
                          <span className="px-3.5 py-2 rounded-[2px] bg-[#6B4A2F]/15 dark:bg-[#6B4A2F]/35 border border-[#6B4A2F]/35 text-[#6B4A2F] dark:text-[#D3DB9E] font-semibold">
                            Awaiting Hygiene Check
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setLiveTrackBooking(b)}
                          className="btn-framed-primary py-2 px-4 text-sm inline-flex items-center gap-2"
                        >
                          <Navigation className="w-4 h-4" />
                          <span>Track This Truck Live</span>
                        </button>
                      </div>

                      {/* Two-sided inDrive Bid / Counter Negotiation */}
                      {(b.status === 'pending' || b.status === 'negotiating') && (
                        <div className="glass-panel-subtle p-4 rounded-[3px] flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleNegotiate(b.id, 'accept')}
                            className="btn-framed-primary py-2 px-4 text-sm"
                          >
                            Accept {formatNpr(b.agreedPriceNpr)}
                          </button>
                          <input
                            type="number"
                            value={counterPriceByBooking[b.id] ?? b.agreedPriceNpr}
                            onChange={(e) =>
                              setCounterPriceByBooking({
                                ...counterPriceByBooking,
                                [b.id]: Number(e.target.value),
                              })
                            }
                            className="glass-input w-36 px-3 py-2 rounded-[2px] text-sm font-mono tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => handleNegotiate(b.id, 'counter')}
                            className="glass-input px-3.5 py-2 text-sm font-semibold rounded-[2px]"
                          >
                            Counter
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNegotiate(b.id, 'reject')}
                            className="glass-input px-3.5 py-2 text-[#47584A] dark:text-[#C8D3B3] text-sm font-semibold rounded-[2px]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {/* Live Road-Traced Tracking + Checkpoints */}
                      {b.shipment && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                          <div className="lg:col-span-5 space-y-3">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-mono font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                                {b.shipment.trackingNumber}
                              </span>
                              <span className="font-mono text-[#6B4A2F] dark:text-[#D3DB9E] font-semibold tabular-nums">
                                ETA {b.shipment.etaMinutes ? `${b.shipment.etaMinutes}m` : b.shipment.estimatedDeliveryAt}
                              </span>
                            </div>
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                              {b.shipment.updates.map((u: any) => (
                                <div
                                  key={u.id}
                                  className="text-sm border-b border-[#1B2A1F]/12 dark:border-[#EEF0E3]/12 pb-2 last:border-b-0"
                                >
                                  <div className="flex justify-between font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                                    <span className="capitalize">
                                      {String(u.status).replace('_', ' ')} · {u.locationName}
                                    </span>
                                    <span className="font-mono text-xs text-[#47584A] dark:text-[#C8D3B3]">
                                      {new Date(u.createdAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  </div>
                                  <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">{u.notes}</div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="lg:col-span-7">
                            <NepalRouteMap
                              animatedTrips={[bookingTrip]}
                              activeTripId={bookingTrip.id}
                              elapsedSec={elapsedSec}
                              speedMultiplier={speedMultiplier}
                              markers={[
                                {
                                  city: b.shipment.lastReportedCity,
                                  lat: b.shipment.lastReportedLat,
                                  lng: b.shipment.lastReportedLng,
                                  title: `Ping: ${b.shipment.lastReportedCity}`,
                                  subtitle: `${b.shipment.pingIntervalMinutes || 3}-min ping`,
                                  kind: 'interval_ping',
                                },
                              ]}
                              heightClass="h-[240px]"
                              footerLabel={`${b.operatorName || 'Driver'} · ${b.operatorPlate || b.vehicle.registrationNumber}`}
                            />
                          </div>
                        </div>
                      )}

                      {/* Driver Contact (Text & Video) + Ratings */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1B2A1F]/14 dark:border-[#EEF0E3]/14">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenChat({ bookingId: b.id })}
                            className="glass-input px-4 py-2 text-[#1B2A1F] dark:text-[#EEF0E3] text-sm font-semibold rounded-[2px] inline-flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E]" />
                            <span>Chat Driver</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onStartVideoCall({
                                userId: b.operatorId,
                                name: b.operatorName || 'Dorje',
                                roleLabel: 'Driver',
                              })
                            }
                            className="btn-framed-primary py-2 px-4 text-sm"
                          >
                            <Video className="w-4 h-4" />
                            <span>Video Call</span>
                          </button>

                          {!isSeller && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewDraft({ bookingId: b.id, targetRole: 'seller', rating: 5, comment: '' })
                                }
                                className="glass-input px-3.5 py-2 text-[#6B4A2F] dark:text-[#D3DB9E] text-sm font-semibold rounded-[2px] inline-flex items-center gap-1.5"
                              >
                                <Star className="w-4 h-4" />
                                <span>Rate Seller</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewDraft({ bookingId: b.id, targetRole: 'operator', rating: 5, comment: '' })
                                }
                                className="glass-input px-3.5 py-2 text-[#1B2A1F] dark:text-[#EEF0E3] text-sm font-semibold rounded-[2px] inline-flex items-center gap-1.5"
                              >
                                <CheckCircle2 className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E]" />
                                <span>Rate Driver</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                data-tour="seller-profile-card"
                onSubmit={handleSaveProfile}
                className="lg:col-span-7 surface-paper rounded-[4px] p-6 space-y-4"
              >
                <h2 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">Account Profile</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                      Nepali Phone
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+9779841234567"
                      className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                      Farm / Market Business Name
                    </label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
                    />
                  </div>
                  <CitySelect label="Primary City" value={city} onChange={setCity} />
                </div>
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  disabled={savingProfile}
                  className="btn-framed-primary py-2.5 px-5 text-xs"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </motion.button>
              </form>

              {/* Referral & NPR 500 + 250 Rewards */}
              <div className="lg:col-span-5 surface-forest has-grain p-6 space-y-4">
                <div className="flex items-center gap-2 text-[#D3DB9E] text-xs font-bold uppercase tracking-wider">
                  <Gift className="w-4 h-4" />
                  <span>Dobato Rewards</span>
                </div>
                <div>
                  <div className="text-xs text-[#C8D3B3]">Available Freight Credit</div>
                  <div className="font-mono text-3xl font-extrabold text-[#EEF0E3] mt-0.5 tabular-nums">
                    {formatNpr(dbUser?.rewardBalanceNpr ?? 500)}
                  </div>
                </div>
                <div className="bg-[#111A14]/65 border border-[#EEF0E3]/20 rounded-[3px] p-3 text-xs flex items-center justify-between">
                  <span className="text-[#C8D3B3]">Your Referral Code</span>
                  <span className="font-mono font-bold text-[#D3DB9E]">
                    {dbUser?.referralCode || 'DOBATO-USER'}
                  </span>
                </div>
                {!dbUser?.referredByCode && (
                  <form onSubmit={handleClaimReferral} className="space-y-2">
                    <label className="block text-xs font-semibold text-[#C8D3B3]">
                      Claim +NPR 250 Referral Code
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={referralInput}
                        onChange={(e) => setReferralInput(e.target.value)}
                        placeholder="DOBATO500"
                        className="flex-1 px-3 py-2 rounded-[3px] text-xs font-mono uppercase bg-[#111A14] border border-[#EEF0E3]/25 text-[#EEF0E3]"
                      />
                      <button type="submit" disabled={claimingReferral} className="btn-framed-light py-2 px-4 text-xs">
                        {claimingReferral ? '...' : 'Claim'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {onRestartTutorial && (
                <div className="lg:col-span-12 surface-paper rounded-[4px] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-[3px] bg-[#22332A] text-[#D3DB9E] flex items-center justify-center shrink-0">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#1B2A1F] dark:text-[#EEF0E3]">
                        Onboarding &amp; Guided Walkthrough
                      </div>
                      <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                        Replay the interactive {isSeller ? 'Seller' : 'Customer'} product tour anytime from Settings.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRestartTutorial}
                    className="btn-framed-primary py-2 px-4 text-xs whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restart Tutorial</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </GlassViewTransition>
      )}

      {/* Booking Modal */}
      <GlassModal open={Boolean(bookingDraft)} onClose={() => setBookingDraft(null)} maxWidthClass="max-w-lg">
        {bookingDraft && (
          <form onSubmit={handleSubmitBooking} className="p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                  {bookingDraft.match.score}% Match
                </div>
                <h3 className="font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3] mt-0.5">
                  Book {bookingDraft.route.vehicle.makeModel}
                </h3>
                <div className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                  {bookingDraft.route.returnOriginCity} → {bookingDraft.route.returnDestinationCity}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBookingDraft(null)}
                className="text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  max={bookingDraft.route.availableReturnCapacityKg}
                  value={bookedWeightKg}
                  onChange={(e) => setBookedWeightKg(Number(e.target.value) || 10)}
                  className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                  Offer (NPR)
                </label>
                <input
                  type="number"
                  required
                  min={500}
                  value={offerNpr}
                  onChange={(e) => setOfferNpr(Number(e.target.value) || 500)}
                  className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <input
              type="text"
              value={bookingNotes}
              onChange={(e) => setBookingNotes(e.target.value)}
              placeholder="Pickup note for driver..."
              className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingDraft(null)}
                className="px-4 py-2 text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3]"
              >
                Cancel
              </button>
              <button type="submit" disabled={submittingBooking} className="btn-framed-primary py-2 px-5 text-xs">
                {submittingBooking ? 'Booking...' : 'Submit Request'}
              </button>
            </div>
          </form>
        )}
      </GlassModal>

      {/* Review Seller / Operator Modal */}
      <GlassModal open={Boolean(reviewDraft)} onClose={() => setReviewDraft(null)} maxWidthClass="max-w-md">
        {reviewDraft && (
          <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
            <h3 className="font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3]">
              Rate {reviewDraft.targetRole === 'seller' ? 'Produce Seller' : 'Driver / Operator'}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">Rating</label>
              <select
                value={reviewDraft.rating}
                onChange={(e) => setReviewDraft({ ...reviewDraft, rating: Number(e.target.value) })}
                className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Stars
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">Review</label>
              <textarea
                rows={3}
                value={reviewDraft.comment}
                onChange={(e) => setReviewDraft({ ...reviewDraft, comment: e.target.value })}
                placeholder="Freshness, hygiene, timeliness..."
                className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewDraft(null)}
                className="px-4 py-2 text-xs text-[#47584A] dark:text-[#C8D3B3]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-framed-primary py-2 px-4 text-xs">
                Submit Review
              </button>
            </div>
          </form>
        )}
      </GlassModal>
      {/* Individual Live Truck Tracking Modal */}
      <GlassModal
        open={Boolean(liveTrackBooking)}
        onClose={() => setLiveTrackBooking(null)}
        maxWidthClass="max-w-4xl"
      >
        {liveTrackBooking && (
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
              <div>
                <div className="text-sm font-bold text-[#3E5530] dark:text-[#D3DB9E] uppercase tracking-wider">
                  Individual Live Truck Tracker
                </div>
                <h3 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3] mt-0.5">
                  {liveTrackBooking.vehicle?.makeModel} · {liveTrackBooking.operatorPlate || liveTrackBooking.vehicle?.registrationNumber}
                </h3>
                <div className="text-sm text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                  Driver: <strong className="text-[#1B2A1F] dark:text-[#EEF0E3]">{liveTrackBooking.operatorName || 'Dorje'}</strong> ·{' '}
                  {liveTrackBooking.cargo?.pickupCity} → {liveTrackBooking.cargo?.deliveryCity} · {liveTrackBooking.cargo?.title}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = liveTrackBooking;
                    setLiveTrackBooking(null);
                    onStartVideoCall({
                      userId: target.operatorId || 2,
                      name: target.operatorName || 'Dorje',
                      roleLabel: 'Driver',
                    });
                  }}
                  className="btn-framed-primary py-2 px-3.5 text-sm"
                >
                  <Video className="w-4 h-4" />
                  <span>Video Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLiveTrackBooking(null)}
                  className="p-2 rounded-[2px] glass-input text-[#47584A] dark:text-[#C8D3B3]"
                  aria-label="Close live truck tracker"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="surface-forest p-4 rounded-[4px]">
              <LiveTruckMap
                stops={NEPAL_MAP_STOPS}
                segments={NEPAL_MAP_SEGMENTS}
                trips={[buildBookingTrackedTrip(liveTrackBooking)]}
                activeTripId={`booking-truck-${liveTrackBooking.id}`}
                onSelectTrip={() => {}}
                elapsedSec={elapsedSec}
                speedMultiplier={speedMultiplier}
                onToggleSpeed={handleToggleSpeed}
                isPlaying={isPlaying}
                onTogglePlay={handleTogglePlay}
                pingIntervalMinutes={liveTrackBooking.shipment?.pingIntervalMinutes || 3}
                lastPingAt={liveTrackBooking.shipment?.lastPingAt}
                nextPingAt={liveTrackBooking.shipment?.nextPingAt}
                etaMinutes={liveTrackBooking.shipment?.etaMinutes}
                heightClass="h-[420px]"
              />
            </div>
          </div>
        )}
      </GlassModal>
    </div>
  );
};
