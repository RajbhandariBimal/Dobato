import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Compass,
  KeyRound,
  MessageSquare,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  BOOKING_STATUS_LABELS,
  formatDualDate,
  formatNpr,
  HYGIENE_CHECKLIST_ITEMS,
  TRANSLATIONS,
  VEHICLE_TYPES,
} from '../shared/nepalData';
import { CitySelect } from './CitySelect';
import { GlassSegmentedTabs, GlassViewTransition } from './GlassUI';
import { VideoCallTarget } from './VideoCallModal';

export type OperatorTabId = 'offers' | 'bookings' | 'return' | 'fleet' | 'schedule' | 'verify';

interface OperatorDashboardProps {
  onGlobalRefresh: () => Promise<void>;
  onOpenChat: (context: { vehicleRouteId?: number; cargoRequestId?: number; bookingId?: number }) => Promise<void>;
  onStartVideoCall: (target: VideoCallTarget) => void;
  onOpenHelp: () => void;
  activeTab?: OperatorTabId;
  onTabChange?: (tab: OperatorTabId) => void;
  onRestartTutorial?: () => void;
}

export const OperatorDashboard: React.FC<OperatorDashboardProps> = ({
  onGlobalRefresh,
  onOpenChat,
  onStartVideoCall,
  onOpenHelp,
  activeTab: controlledTab,
  onTabChange,
  onRestartTutorial,
}) => {
  const { dbUser, company, lang, apiFetch, refreshProfile } = useAuth();
  const t = TRANSLATIONS[lang];

  const [internalTab, setInternalTab] = useState<OperatorTabId>('offers');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: OperatorTabId) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [offerPriceMap, setOfferPriceMap] = useState<Record<number, number>>({});
  const [offerVehicleMap, setOfferVehicleMap] = useState<Record<number, number>>({});
  const [busyOfferId, setBusyOfferId] = useState<number | null>(null);

  // Operator Identity & Vehicle Plate Verification
  const [dlNumber, setDlNumber] = useState(dbUser?.drivingLicenseNumber || '');
  const [nagariktaNumber, setNagariktaNumber] = useState(dbUser?.nagariktaNumber || '');
  const [plateNumber, setPlateNumber] = useState(dbUser?.vehicleNumberPlate || '');
  const [verifyingCreds, setVerifyingCreds] = useState(false);

  // Register Vehicle form
  const [vRegNo, setVRegNo] = useState('');
  const [vType, setVType] = useState('refrigerated');
  const [vMakeModel, setVMakeModel] = useState('');
  const [vMaxCap, setVMaxCap] = useState(4000);
  const [vCity, setVCity] = useState('Pokhara');
  const [vRefrig, setVRefrig] = useState(true);

  // Schedule Return Route form
  const [rVehicleId, setRVehicleId] = useState<number>(0);
  const [rOrigin, setROrigin] = useState('Kathmandu');
  const [rDest, setRDest] = useState('Pokhara');
  const [rRetOrigin, setRRetOrigin] = useState('Pokhara');
  const [rRetDest, setRRetDest] = useState('Kathmandu');
  const [rOutDate, setROutDate] = useState('2026-12-06');
  const [rRetDate, setRRetDate] = useState('2026-12-08');
  const [rArrDate, setRArrDate] = useState('2026-12-09');
  const [rRetCap, setRRetCap] = useState(3000);
  const [rRateKg, setRRateKg] = useState(8);

  // Pre-Trip Hygiene Checklists, OTP inputs, and Interval Ping controls per booking
  const [hygieneState, setHygieneState] = useState<Record<number, Record<string, boolean>>>({});
  const [pickupOtpMap, setPickupOtpMap] = useState<Record<number, string>>({});
  const [deliveryOtpMap, setDeliveryOtpMap] = useState<Record<number, string>>({});
  const [pingCityMap, setPingCityMap] = useState<Record<number, string>>({});
  const [pingEtaMap, setPingEtaMap] = useState<Record<number, number>>({});
  const [counterOfferMap, setCounterOfferMap] = useState<Record<number, number>>({});

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/operator/dashboard');
      setData(res);
      if (res.vehicles?.length > 0 && !rVehicleId) {
        setRVehicleId(res.vehicles[0].id);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, rVehicleId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (dbUser) {
      setDlNumber(dbUser.drivingLicenseNumber || '');
      setNagariktaNumber(dbUser.nagariktaNumber || '');
      setPlateNumber(dbUser.vehicleNumberPlate || '');
    }
  }, [dbUser]);

  const handleVerifyCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingCreds(true);
    setError('');
    setBanner('');
    try {
      await apiFetch('/api/operator/verify-credentials', {
        method: 'POST',
        body: JSON.stringify({
          drivingLicenseNumber: dlNumber.trim(),
          nagariktaNumber: nagariktaNumber.trim(),
          vehicleNumberPlate: plateNumber.trim(),
        }),
      });
      await refreshProfile();
      setBanner('Driving License, Nagarikta & Vehicle Number Plate verified.');
    } catch (err: any) {
      setError(err?.message || 'Verification failed.');
    } finally {
      setVerifyingCreds(false);
    }
  };

  const handleHygieneSubmit = async (bookingId: number) => {
    setError('');
    setBanner('');
    const checks = hygieneState[bookingId] || {};
    try {
      await apiFetch(`/api/bookings/${bookingId}/hygiene-check`, {
        method: 'POST',
        body: JSON.stringify({
          sanitizedDeck: Boolean(checks.sanitizedDeck),
          ventilatedOrColdChain: Boolean(checks.ventilatedOrColdChain),
          chemicalSeparation: Boolean(checks.chemicalSeparation),
          cleanCratesConfirmed: Boolean(checks.cleanCratesConfirmed),
        }),
      });
      setBanner('Pre-Trip Transfer Hygiene Verified! Enter Seller Pickup OTP to begin transit.');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err?.message || 'Complete all 4 hygiene items.');
    }
  };

  const handleVerifyPickupOtp = async (bookingId: number) => {
    setError('');
    setBanner('');
    try {
      await apiFetch(`/api/bookings/${bookingId}/verify-pickup-otp`, {
        method: 'POST',
        body: JSON.stringify({ otp: (pickupOtpMap[bookingId] || '').trim() }),
      });
      setBanner('Pickup OTP verified! Shipment is now In Transit with 3-min interval ping tracking.');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err?.message || 'Invalid Pickup OTP.');
    }
  };

  const handlePublishIntervalPing = async (trackingNumber: string, bookingId: number, fallbackCity: string) => {
    setError('');
    setBanner('');
    try {
      await apiFetch(`/api/shipments/${encodeURIComponent(trackingNumber)}/ping`, {
        method: 'POST',
        body: JSON.stringify({
          locationName: pingCityMap[bookingId] || fallbackCity,
          etaMinutes: pingEtaMap[bookingId] || 140,
        }),
      });
      setBanner(`3-min interval ping broadcast for ${trackingNumber}.`);
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err?.message || 'Ping update failed.');
    }
  };

  const handleVerifyDeliveryOtp = async (bookingId: number) => {
    setError('');
    setBanner('');
    try {
      await apiFetch(`/api/bookings/${bookingId}/verify-delivery-otp`, {
        method: 'POST',
        body: JSON.stringify({ otp: (deliveryOtpMap[bookingId] || '').trim() }),
      });
      setBanner('Delivery OTP verified! Trip completed and payment settled.');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err?.message || 'Invalid Delivery OTP.');
    }
  };

  const handleAcceptOffer = async (cargo: any) => {
    setError('');
    setBanner('');
    setBusyOfferId(cargo.id);
    try {
      const selectedVehicleId = offerVehicleMap[cargo.id] || rVehicleId || undefined;
      await apiFetch(`/api/operator/offers/${cargo.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: selectedVehicleId,
          acceptedPriceNpr: cargo.budgetNpr,
        }),
      });
      setBanner(`Offer accepted for ${cargo.title}! Complete hygiene & pickup code in My Trips.`);
      setTab('bookings');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err?.message || 'Unable to accept offer.');
    } finally {
      setBusyOfferId(null);
    }
  };

  const handleCounterOffer = async (cargo: any) => {
    setError('');
    setBanner('');
    setBusyOfferId(cargo.id);
    try {
      const proposed = offerPriceMap[cargo.id] || cargo.budgetNpr;
      const selectedVehicleId = offerVehicleMap[cargo.id] || rVehicleId || undefined;
      await apiFetch(`/api/operator/offers/${cargo.id}/counter`, {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: selectedVehicleId,
          proposedPriceNpr: proposed,
        }),
      });
      setBanner(`Bid of ${formatNpr(proposed)} sent to ${cargo.sellerName}.`);
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err?.message || 'Unable to send counter bid.');
    } finally {
      setBusyOfferId(null);
    }
  };

  const handleBookingAction = async (bookingId: number, action: 'accept' | 'counter' | 'reject') => {
    setError('');
    try {
      await apiFetch(`/api/bookings/${bookingId}/negotiate`, {
        method: 'POST',
        body: JSON.stringify({ action, proposedPriceNpr: counterOfferMap[bookingId] }),
      });
      setBanner(`Booking ${action}ed.`);
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRegisterVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch('/api/operator/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          registrationNumber: vRegNo,
          vehicleType: vType,
          makeModel: vMakeModel,
          maxCapacityKg: vMaxCap,
          currentCity: vCity,
          isRefrigerated: vRefrig,
        }),
      });
      setVRegNo('');
      setVMakeModel('');
      setRVehicleId(res.vehicle.id);
      setBanner('Vehicle added to verified fleet.');
      setTab('schedule');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handlePublishRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/operator/routes', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: rVehicleId,
          originCity: rOrigin,
          destinationCity: rDest,
          returnOriginCity: rRetOrigin,
          returnDestinationCity: rRetDest,
          outboundDepartureDate: rOutDate,
          returnDepartureDate: rRetDate,
          estimatedArrivalDate: rArrDate,
          availableReturnCapacityKg: rRetCap,
          pricingModel: 'per_kg',
          ratePerKgNpr: rRateKg,
        }),
      });
      setBanner('Return corridor route published.');
      setTab('return');
      await loadDashboard();
      await onGlobalRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const isDriverVerified = dbUser?.operatorVerificationStatus === 'verified';

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="surface-canopy has-grain p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 border border-[#EEF0E3]/25">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold uppercase tracking-[0.12em] text-[#D3DB9E]">
            <span>Freelance Driver Hub</span>
            <span>·</span>
            <span className={isDriverVerified ? 'text-[#D3DB9E]' : 'text-[#EEF0E3]'}>
              {isDriverVerified ? 'Verified Driver' : 'Verification Needed'}
            </span>
          </div>
          <h1 className="font-masthead text-4xl sm:text-5xl text-[#EEF0E3] mt-1">
            {company?.companyName || dbUser?.fullName || 'Dobato Driver'}
          </h1>
        </div>

        <GlassSegmentedTabs
          layoutId="operator-tab"
          activeId={tab}
          onChange={setTab}
          items={[
            { id: 'offers', label: `Open Offers (${data?.openOffers?.length ?? 0})` },
            { id: 'bookings', label: `My Trips (${data?.bookings?.length ?? 0})` },
            { id: 'return', label: 'Route Matches' },
            { id: 'fleet', label: 'Trucks' },
            { id: 'schedule', label: 'Add Route' },
            { id: 'verify', label: 'KYC' },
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
        <div className="surface-paper rounded-[4px] p-4">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">Open Offers</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
            {data?.metrics?.openOffersCount ?? data?.openOffers?.length ?? 0}
          </div>
        </div>
        <div className="surface-paper rounded-[4px] p-4">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">My Trucks</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
            {data?.metrics?.totalVehicles ?? 0}
          </div>
        </div>
        <div data-tour="operator-earnings-kpi" className="surface-paper rounded-[4px] p-4">
          <div className="text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3]">Earnings + Bonus</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
            {formatNpr((data?.metrics?.earningsNpr ?? 0) + (dbUser?.rewardBalanceNpr ?? 500))}
          </div>
        </div>
        <div className="surface-paper rounded-[4px] p-4 flex flex-col justify-between">
          <div className="text-sm font-semibold text-[#6B4A2F] dark:text-[#D3DB9E]">Roadside Help</div>
          <button
            type="button"
            onClick={onOpenHelp}
            className="mt-1.5 py-2.5 px-3 rounded-[2px] bg-[#6B4A2F] hover:bg-[#573B24] border border-[#EEF0E3]/25 text-[#EEF0E3] text-sm font-bold inline-flex items-center justify-center gap-1.5"
          >
            <AlertTriangle className="w-4 h-4 text-[#D3DB9E]" />
            <span>Emergency SOS</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="surface-paper rounded-[4px] p-10 text-center text-base font-medium text-[#47584A] dark:text-[#C8D3B3]">
          Loading offers &amp; trips...
        </div>
      ) : (
        <GlassViewTransition viewKey={tab}>
          {tab === 'offers' && (
            <div data-tour="operator-offers-feed" className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-2xl sm:text-3xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                  Live Seller Offers — Accept or Bid
                </h2>
                <span className="text-sm font-semibold text-[#3E5530] dark:text-[#D3DB9E]">
                  {data?.openOffers?.length || 0} available loads
                </span>
              </div>

              {!data?.openOffers || data.openOffers.length === 0 ? (
                <div className="surface-paper rounded-[4px] p-12 text-center text-base text-[#47584A] dark:text-[#C8D3B3]">
                  No open seller offers right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {data.openOffers.map((offer: any, idx: number) => {
                    const depDual = formatDualDate(offer.pickupDate, lang);
                    const isBusy = busyOfferId === offer.id;
                    const myBid = offer.myOfferBooking;

                    return (
                      <div
                        key={offer.id}
                        data-tour={idx === 0 ? 'operator-first-offer' : undefined}
                        className="surface-paper rounded-[4px] p-6 flex flex-col justify-between space-y-5"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#3E5530] dark:text-[#D3DB9E]">
                                <span>{offer.pickupCity} → {offer.deliveryCity}</span>
                                <span>·</span>
                                <span className="font-mono">{offer.distanceKm} km</span>
                              </div>
                              <h3 className="mt-1 font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                                {offer.title}
                              </h3>
                              <div className="mt-1 text-sm text-[#47584A] dark:text-[#C8D3B3]">
                                Seller: <strong className="text-[#1B2A1F] dark:text-[#EEF0E3]">{offer.sellerName}</strong> ·{' '}
                                <span className="font-mono font-semibold">{offer.weightKg.toLocaleString()} kg</span> · {depDual.ad}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-xs font-semibold uppercase tracking-wider text-[#47584A] dark:text-[#C8D3B3]">
                                Offered Fare
                              </div>
                              <div className="font-mono text-2xl font-extrabold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
                                {formatNpr(offer.budgetNpr)}
                              </div>
                            </div>
                          </div>

                          {myBid && (
                            <div className="px-3.5 py-2.5 rounded-[3px] bg-[#22332A] border border-[#D3DB9E]/45 text-sm font-semibold text-[#D3DB9E]">
                              Your Bid Sent: {formatNpr(myBid.agreedPriceNpr)} (Awaiting Seller)
                            </div>
                          )}

                          {data?.vehicles?.length > 1 && (
                            <div>
                              <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                                Assign Truck
                              </label>
                              <select
                                value={offerVehicleMap[offer.id] || data.vehicles[0].id}
                                onChange={(e) =>
                                  setOfferVehicleMap({ ...offerVehicleMap, [offer.id]: Number(e.target.value) })
                                }
                                className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
                              >
                                {data.vehicles.map((v: any) => (
                                  <option key={v.id} value={v.id}>
                                    {v.registrationNumber} — {v.makeModel}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 pt-2 border-t border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAcceptOffer(offer)}
                              className="btn-framed-primary flex-1 py-2.5 px-4 text-sm disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{isBusy ? 'Accepting...' : `Accept ${formatNpr(offer.budgetNpr)}`}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenChat({ cargoRequestId: offer.id })}
                              className="glass-input px-3.5 py-2.5 text-sm font-semibold rounded-[2px] inline-flex items-center gap-1.5"
                            >
                              <MessageSquare className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E]" />
                              <span>Chat</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onStartVideoCall({
                                  userId: offer.sellerId || offer.customerId,
                                  name: offer.sellerName || 'Yujash Pradhan',
                                  roleLabel: 'Seller',
                                })
                              }
                              className="glass-input px-3.5 py-2.5 text-sm font-semibold rounded-[2px] inline-flex items-center gap-1.5"
                            >
                              <Video className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E]" />
                              <span>Call</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={500}
                              value={offerPriceMap[offer.id] ?? offer.budgetNpr}
                              onChange={(e) =>
                                setOfferPriceMap({ ...offerPriceMap, [offer.id]: Number(e.target.value) || 500 })
                              }
                              className="glass-input w-36 px-3 py-2 rounded-[2px] text-sm font-mono tabular-nums"
                              aria-label="Counter fare in NPR"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCounterOffer(offer)}
                              className="glass-input flex-1 py-2 px-4 text-sm font-semibold rounded-[2px] hover:border-[#6A7F4B] disabled:opacity-60"
                            >
                              Counter Fare
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-6">
              {data?.bookings?.length === 0 ? (
                <div
                  data-tour="operator-trip-card"
                  className="surface-paper rounded-[4px] p-12 text-center text-base text-[#47584A] dark:text-[#C8D3B3]"
                >
                  No trips yet. Accept an offer in Open Offers.
                </div>
              ) : (
                data.bookings.map((b: any, idx: number) => {
                  const statusLabel = BOOKING_STATUS_LABELS[b.status]?.[lang] || b.status;
                  const checks = hygieneState[b.id] || {};
                  return (
                    <div key={b.id} className="surface-paper rounded-[4px] p-6 space-y-5">
                      <div
                        data-tour={idx === 0 ? 'operator-trip-card' : undefined}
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
                            Seller: {b.sellerName} · Buyer: {b.customerName} · {b.vehicle.registrationNumber}
                          </div>
                        </div>

                        <div className="text-right space-y-2">
                          <div className="font-mono text-2xl font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
                            {formatNpr(b.agreedPriceNpr)}
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenChat({ bookingId: b.id })}
                              className="glass-input px-3.5 py-2 text-[#1B2A1F] dark:text-[#EEF0E3] text-sm font-semibold rounded-[2px] inline-flex items-center gap-1.5"
                            >
                              <MessageSquare className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E]" />
                              <span>Chat</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onStartVideoCall({
                                  userId: b.customerId,
                                  name: b.customerName || 'Yujash Pradhan',
                                  roleLabel: 'Customer',
                                })
                              }
                              className="btn-framed-primary py-2 px-3.5 text-sm"
                            >
                              <Video className="w-4 h-4" />
                              <span>Call</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Accept / Counter */}
                      {(b.status === 'pending' || b.status === 'negotiating') && (
                        <div className="glass-panel-subtle p-4 rounded-[3px] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleBookingAction(b.id, 'accept')}
                              className="btn-framed-primary py-2 px-4 text-sm"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Accept</span>
                            </button>
                            <input
                              type="number"
                              value={counterOfferMap[b.id] ?? b.agreedPriceNpr}
                              onChange={(e) =>
                                setCounterOfferMap({ ...counterOfferMap, [b.id]: Number(e.target.value) })
                              }
                              className="glass-input w-32 px-3 py-2 rounded-[2px] text-sm font-mono tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handleBookingAction(b.id, 'counter')}
                              className="px-3.5 py-2 glass-input text-[#1B2A1F] dark:text-[#EEF0E3] text-sm font-semibold rounded-[2px]"
                            >
                              Counter
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleBookingAction(b.id, 'reject')}
                            className="px-3.5 py-2 bg-[#6B4A2F]/15 dark:bg-[#6B4A2F]/40 border border-[#6B4A2F]/45 text-[#6B4A2F] dark:text-[#EEF0E3] text-sm font-semibold rounded-[2px]"
                          >
                            Decline
                          </button>
                        </div>
                      )}

                      {/* Step 1: Pre-Trip Transfer Hygiene Verification */}
                      {['confirmed', 'pickup_scheduled'].includes(b.status) && !b.hygieneVerified && (
                        <div className="surface-forest p-4 rounded-[3px] space-y-3">
                          <div className="flex items-center gap-2 text-sm font-bold text-[#D3DB9E]">
                            <ShieldCheck className="w-4 h-4" />
                            <span>Pre-Trip Hygiene Check</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {HYGIENE_CHECKLIST_ITEMS.map((item) => (
                              <label
                                key={item.key}
                                className="flex items-center gap-2.5 p-3 rounded-[2px] bg-[#111A14]/65 border border-[#EEF0E3]/18 text-sm text-[#EEF0E3] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(checks[item.key])}
                                  onChange={(e) =>
                                    setHygieneState({
                                      ...hygieneState,
                                      [b.id]: { ...checks, [item.key]: e.target.checked },
                                    })
                                  }
                                  className="rounded-[2px] border-[#EEF0E3]/30 accent-[#D3DB9E] w-4 h-4"
                                />
                                <span>{item.label}</span>
                              </label>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleHygieneSubmit(b.id)}
                            className="btn-framed-light py-2 px-4 text-sm"
                          >
                            Confirm Hygiene
                          </button>
                        </div>
                      )}

                      {/* Step 2: Pickup Code Handshake */}
                      {['confirmed', 'pickup_scheduled'].includes(b.status) && b.hygieneVerified && (
                        <div className="glass-panel-subtle p-4 rounded-[3px] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#3E5530] dark:text-[#D3DB9E]">
                            <KeyRound className="w-4 h-4" />
                            <span>Enter Seller&apos;s 4-Digit Pickup Code</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={pickupOtpMap[b.id] || ''}
                              onChange={(e) =>
                                setPickupOtpMap({
                                  ...pickupOtpMap,
                                  [b.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                                })
                              }
                              placeholder="Any 4 digits"
                              className="glass-input w-36 px-3 py-2 rounded-[2px] text-base font-mono tracking-widest"
                            />
                            <button
                              type="button"
                              onClick={() => handleVerifyPickupOtp(b.id)}
                              className="btn-framed-primary py-2 px-4 text-sm"
                            >
                              Verify Pickup
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Step 3: Interval-Ping Location Refresh + Delivery Code */}
                      {['picked_up', 'in_transit'].includes(b.status) && (
                        <div className="space-y-3">
                          {b.shipment && (
                            <div className="glass-panel-subtle p-4 rounded-[3px] space-y-3">
                              <div className="flex items-center justify-between text-sm">
                                <span className="font-bold text-[#3E5530] dark:text-[#D3DB9E] inline-flex items-center gap-1.5">
                                  <Radio className="w-4 h-4 animate-pulse" />
                                  Live Ping ({b.shipment.pingIntervalMinutes || 3} min)
                                </span>
                                <span className="font-mono text-[#47584A] dark:text-[#C8D3B3]">
                                  {b.shipment.trackingNumber} · ETA {b.shipment.etaMinutes}m
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                                <CitySelect
                                  label="Current Location"
                                  value={pingCityMap[b.id] || b.shipment.lastReportedCity || 'Mugling'}
                                  onChange={(val) => setPingCityMap({ ...pingCityMap, [b.id]: val })}
                                />
                                <div>
                                  <label className="block text-sm font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                                    ETA (mins)
                                  </label>
                                  <input
                                    type="number"
                                    min={5}
                                    value={pingEtaMap[b.id] ?? b.shipment.etaMinutes ?? 120}
                                    onChange={(e) =>
                                      setPingEtaMap({ ...pingEtaMap, [b.id]: Number(e.target.value) || 30 })
                                    }
                                    className="glass-input w-full px-3 py-2.5 rounded-[3px] text-base font-mono tabular-nums min-h-[44px]"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePublishIntervalPing(b.shipment.trackingNumber, b.id, b.shipment.lastReportedCity)
                                  }
                                  className="btn-framed-primary py-2.5 px-4 text-sm min-h-[44px]"
                                >
                                  Send Location Ping
                                </button>
                              </div>
                            </div>
                          )}

                          <div
                            data-tour="operator-delivery-action"
                            className="surface-forest p-4 rounded-[3px] flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2 text-sm font-semibold text-[#D3DB9E]">
                              <KeyRound className="w-4 h-4" />
                              <span>Enter Customer&apos;s 4-Digit Delivery Code</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                value={deliveryOtpMap[b.id] || ''}
                                onChange={(e) =>
                                  setDeliveryOtpMap({
                                    ...deliveryOtpMap,
                                    [b.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                                  })
                                }
                                placeholder="Any 4 digits"
                                className="w-36 px-3 py-2 rounded-[2px] text-base font-mono tracking-widest bg-[#111A14] border border-[#EEF0E3]/25 text-[#EEF0E3]"
                              />
                              <button
                                type="button"
                                onClick={() => handleVerifyDeliveryOtp(b.id)}
                                className="btn-framed-light py-2 px-4 text-sm"
                              >
                                Complete Delivery
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'return' && (
            <div
              data-tour={!data?.nextReturnOpportunities?.length ? 'operator-return-matches' : undefined}
              className="surface-forest has-grain rounded-[4px] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-2xl text-[#EEF0E3]">{t.nextReturnJourney}</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('fleet')}
                    className="px-3.5 py-2 rounded-[2px] bg-[#111A14]/65 hover:bg-[#111A14] border border-[#EEF0E3]/25 text-[#EEF0E3] text-xs font-semibold"
                  >
                    + Add Vehicle
                  </button>
                  <button type="button" onClick={() => setTab('schedule')} className="btn-framed-light py-2 px-3.5 text-xs">
                    + Add Route
                  </button>
                </div>
              </div>

              {data?.nextReturnOpportunities?.map(({ route, matches }: any, idx: number) => {
                const depDual = formatDualDate(route.returnDepartureDate, lang);
                return (
                  <div
                    key={route.id}
                    data-tour={idx === 0 ? 'operator-return-matches' : undefined}
                    className="bg-[#111A14]/65 border border-[#EEF0E3]/22 rounded-[4px] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#EEF0E3]/15">
                      <div>
                        <div className="text-xs font-mono text-[#D3DB9E] font-bold">
                          {route.vehicle.registrationNumber} · {route.vehicle.makeModel}
                        </div>
                        <h3 className="mt-1 font-editorial text-xl text-[#EEF0E3]">
                          Return: {route.returnOriginCity} → {route.returnDestinationCity}
                        </h3>
                        <div className="text-xs text-[#C8D3B3] mt-1 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#D3DB9E]" />
                          <span>
                            {depDual.ad} · {route.routeDistanceKm} km
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-2xl font-bold text-[#D3DB9E] tabular-nums">
                          {route.availableReturnCapacityKg.toLocaleString()} kg
                        </div>
                        <div className="text-xs text-[#C8D3B3]">Open return capacity</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {matches.map(({ cargo, match }: any) => (
                        <div
                          key={cargo.id}
                          className="bg-[#22332A]/75 border border-[#EEF0E3]/15 p-3.5 rounded-[3px] flex justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-bold text-[#EEF0E3]">{cargo.title}</div>
                            <div className="text-xs text-[#C8D3B3] mt-0.5">
                              {cargo.pickupCity} → {cargo.deliveryCity} · {cargo.weightKg} kg
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-sm font-bold text-[#D3DB9E] tabular-nums">{match.score}%</div>
                            <button
                              type="button"
                              onClick={() => onOpenChat({ cargoRequestId: cargo.id })}
                              className="text-[11px] font-semibold text-[#EEF0E3] hover:text-[#D3DB9E] underline"
                            >
                              Message
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'fleet' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                data-tour="operator-fleet-form"
                onSubmit={handleRegisterVehicle}
                className="lg:col-span-5 surface-paper rounded-[4px] p-6 space-y-4"
              >
                <h2 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">Register Vehicle</h2>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                    Plate Number
                  </label>
                  <input
                    type="text"
                    required
                    value={vRegNo}
                    onChange={(e) => setVRegNo(e.target.value)}
                    placeholder="BA 3 KHA 7120"
                    className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono uppercase"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                      Category
                    </label>
                    <select
                      value={vType}
                      onChange={(e) => setVType(e.target.value)}
                      className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
                    >
                      {VEHICLE_TYPES.map((vt) => (
                        <option key={vt.value} value={vt.value}>
                          {vt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                      Max kg
                    </label>
                    <input
                      type="number"
                      required
                      min={200}
                      value={vMaxCap}
                      onChange={(e) => setVMaxCap(Number(e.target.value) || 1000)}
                      className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                    Make &amp; Model
                  </label>
                  <input
                    type="text"
                    required
                    value={vMakeModel}
                    onChange={(e) => setVMakeModel(e.target.value)}
                    placeholder="Tata LPT 1109 / Cold-Chain"
                    className="glass-input w-full px-3 py-2 rounded-[3px] text-sm"
                  />
                </div>
                <CitySelect label="Base City" value={vCity} onChange={setVCity} />
                <label className="flex items-center gap-2 text-xs text-[#1B2A1F] dark:text-[#EEF0E3] font-medium">
                  <input
                    type="checkbox"
                    checked={vRefrig}
                    onChange={(e) => setVRefrig(e.target.checked)}
                    className="accent-[#3E5530]"
                  />
                  <span>Refrigerated Cold-Chain</span>
                </label>
                <button type="submit" className="w-full btn-framed-primary py-2.5 text-xs">
                  <Plus className="w-4 h-4" />
                  <span>Register Vehicle</span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-4">
                <h2 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                  Fleet ({data?.vehicles?.length || 0})
                </h2>
                {data?.vehicles?.map((v: any) => (
                  <div key={v.id} className="surface-paper rounded-[4px] p-4 flex gap-4 items-center">
                    <img
                      src={v.photoUrl}
                      alt={v.makeModel}
                      referrerPolicy="no-referrer"
                      className="w-24 h-20 rounded-[3px] object-cover border border-[#1B2A1F]/16 dark:border-[#EEF0E3]/16 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-mono font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                        {v.registrationNumber} · {v.isRefrigerated ? 'Cold-Chain' : 'Standard'}
                      </div>
                      <div className="font-editorial text-lg text-[#1B2A1F] dark:text-[#EEF0E3] truncate">
                        {v.makeModel}
                      </div>
                      <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-1 font-mono tabular-nums">
                        {v.availableCapacityKg.toLocaleString()} / {v.maxCapacityKg.toLocaleString()} kg
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'schedule' && (
            <form
              data-tour="operator-schedule-form"
              onSubmit={handlePublishRoute}
              className="surface-paper rounded-[4px] p-6 max-w-3xl space-y-4"
            >
              <h2 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">Publish Return Corridor</h2>
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">Vehicle</label>
                <select
                  value={rVehicleId}
                  onChange={(e) => setRVehicleId(Number(e.target.value))}
                  className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
                >
                  {data?.vehicles?.map((v: any) => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.makeModel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CitySelect label="Outbound Origin" value={rOrigin} onChange={setROrigin} />
                <CitySelect
                  label="Outbound Destination"
                  value={rDest}
                  onChange={(val) => {
                    setRDest(val);
                    setRRetOrigin(val);
                  }}
                />
                <CitySelect label="Return Pickup" value={rRetOrigin} onChange={setRRetOrigin} />
                <CitySelect label="Return Destination" value={rRetDest} onChange={setRRetDest} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                    Outbound Date
                  </label>
                  <input
                    type="date"
                    value={rOutDate}
                    onChange={(e) => setROutDate(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-[3px] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                    Return Date
                  </label>
                  <input
                    type="date"
                    value={rRetDate}
                    onChange={(e) => setRRetDate(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-[3px] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                    Est. Arrival
                  </label>
                  <input
                    type="date"
                    value={rArrDate}
                    onChange={(e) => setRArrDate(e.target.value)}
                    className="glass-input w-full px-3 py-2 rounded-[3px] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                    Return kg / NPR
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      value={rRetCap}
                      onChange={(e) => setRRetCap(Number(e.target.value) || 500)}
                      className="glass-input w-full px-2 py-2 rounded-[3px] text-xs font-mono tabular-nums"
                    />
                    <input
                      type="number"
                      value={rRateKg}
                      onChange={(e) => setRRateKg(Number(e.target.value) || 5)}
                      className="glass-input w-20 px-2 py-2 rounded-[3px] text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
              <button type="submit" className="btn-framed-primary py-2.5 px-6 text-xs">
                Publish Return Route
              </button>
            </form>
          )}

          {tab === 'verify' && (
            <div className="space-y-6 max-w-2xl">
              <form
                data-tour="operator-kyc-form"
                onSubmit={handleVerifyCredentials}
                className="surface-paper rounded-[4px] p-6 space-y-5"
              >
                <div className="flex items-center justify-between pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                  <h2 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                    Driver KYC: Driving License, Nagarikta &amp; Number Plate
                  </h2>
                  {isDriverVerified && (
                    <span className="px-2.5 py-1 rounded-[2px] bg-[#22332A] text-[#D3DB9E] text-xs font-bold">
                      Verified
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                      Driving License Number
                    </label>
                    <input
                      type="text"
                      required
                      value={dlNumber}
                      onChange={(e) => setDlNumber(e.target.value)}
                      placeholder="04-06-00841921"
                      className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                      Nagarikta (Citizenship) No.
                    </label>
                    <input
                      type="text"
                      required
                      value={nagariktaNumber}
                      onChange={(e) => setNagariktaNumber(e.target.value)}
                      placeholder="27-01-74-09182"
                      className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                      Vehicle Number Plate
                    </label>
                    <input
                      type="text"
                      required
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value)}
                      placeholder="BA 2 KHA 4812"
                      className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono uppercase"
                    />
                  </div>
                </div>
                <button type="submit" disabled={verifyingCreds} className="btn-framed-primary py-2.5 px-6 text-xs">
                  {verifyingCreds ? 'Verifying...' : 'Verify & Save Operator Credentials'}
                </button>
              </form>

              {onRestartTutorial && (
                <div className="surface-paper rounded-[4px] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-[3px] bg-[#22332A] text-[#D3DB9E] flex items-center justify-center shrink-0">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#1B2A1F] dark:text-[#EEF0E3]">
                        Onboarding &amp; Guided Walkthrough
                      </div>
                      <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                        Replay the Freelance Rider interactive product tour anytime from Settings.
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
    </div>
  );
};
