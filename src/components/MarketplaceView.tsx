import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Navigation,
  Package,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Star,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { RouteCandidate } from '../shared/matchingEngine';
import {
  ANTI_RIPENER_OPTIONS,
  formatDualDate,
  formatNpr,
  RIPENESS_OPTIONS,
  VEHICLE_TYPES,
} from '../shared/nepalData';
import { CitySelect } from './CitySelect';
import { LiveTruckMap } from './LiveTruckMap';
import { EASE_OUT_IOS, GlassModal, GlassSegmentedTabs, GlassViewTransition } from './GlassUI';
import { VideoCallTarget } from './VideoCallModal';
import {
  DEFAULT_DOBATO_TRIPS,
  NEPAL_MAP_SEGMENTS,
  NEPAL_MAP_STOPS,
  resolveRouteStopIds,
  TrackedTrip,
} from '../shared/routeTracking';

interface MarketplaceViewProps {
  routes: RouteCandidate[];
  cargoRequests: any[];
  sampleShipments: any[];
  onRefresh: () => Promise<void>;
  onNavigate: (view: 'landing' | 'marketplace' | 'seller' | 'operator' | 'customer' | 'chat') => void;
  onOpenChat: (context: { vehicleRouteId?: number; cargoRequestId?: number; bookingId?: number }) => Promise<void>;
  onStartVideoCall: (target: VideoCallTarget) => void;
  onOpenHelp: () => void;
  elapsedSec: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speedMultiplier: number;
  onToggleSpeed: () => void;
  activeTab?: 'cargo' | 'vehicles' | 'tracking';
  onTabChange?: (tab: 'cargo' | 'vehicles' | 'tracking') => void;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  routes,
  cargoRequests,
  sampleShipments,
  onRefresh,
  onNavigate,
  onOpenChat,
  onStartVideoCall,
  onOpenHelp,
  elapsedSec,
  isPlaying,
  onTogglePlay,
  speedMultiplier,
  onToggleSpeed,
  activeTab: controlledTab,
  onTabChange,
}) => {
  const { lang, dbUser, apiFetch, lastWsEvent } = useAuth();

  const [internalTab, setInternalTab] = useState<'cargo' | 'vehicles' | 'tracking'>('cargo');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: 'cargo' | 'vehicles' | 'tracking') => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [selectedLiveTripId, setSelectedLiveTripId] = useState<string>('tracked-active');
  const [singleFocusMode, setSingleFocusMode] = useState(true);
  const [focusedRoute, setFocusedRoute] = useState<RouteCandidate | null>(null);
  const [originFilter, setOriginFilter] = useState('');
  const [destFilter, setDestFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [minCapFilter, setMinCapFilter] = useState(0);
  const [onlyRefrigerated, setOnlyRefrigerated] = useState(false);

  const [trackingQuery, setTrackingQuery] = useState(sampleShipments[0]?.trackingNumber || 'TRK-NP-2083-1042');
  const [trackedShipment, setTrackedShipment] = useState<any | null>(sampleShipments[0] || null);
  const [trackingError, setTrackingError] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);

  // Produce Order Modal
  const [orderCargo, setOrderCargo] = useState<any | null>(null);
  const [orderMatches, setOrderMatches] = useState<Array<{ route: RouteCandidate; match: any }>>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<number>(0);
  const [orderWeightKg, setOrderWeightKg] = useState(200);
  const [orderOfferNpr, setOrderOfferNpr] = useState(8000);
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');

  // Seller Reviews Modal
  const [reviewsModal, setReviewsModal] = useState<{
    sellerName: string;
    ratingAvg: number;
    reviews: any[];
  } | null>(null);

  // AI Trip Summary state per produce card
  const [aiSummaryMap, setAiSummaryMap] = useState<Record<number, string>>({});
  const [aiBusyId, setAiBusyId] = useState<number | null>(null);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    if (!trackedShipment && sampleShipments.length > 0) {
      setTrackedShipment(sampleShipments[0]);
      setTrackingQuery(sampleShipments[0].trackingNumber);
    }
  }, [sampleShipments, trackedShipment]);

  // Real-time interval-ping live update via WebSocket
  useEffect(() => {
    if (lastWsEvent?.event === 'shipment:ping' && lastWsEvent.payload?.shipment) {
      const updated = lastWsEvent.payload.shipment;
      if (trackedShipment && updated.trackingNumber === trackedShipment.trackingNumber) {
        setTrackedShipment((prev: any) => ({ ...prev, ...updated }));
      }
    }
  }, [lastWsEvent, trackedShipment]);

  const filteredRoutes = useMemo(() => {
    return routes.filter((r) => {
      if (originFilter && !r.returnOriginCity.toLowerCase().includes(originFilter.toLowerCase())) return false;
      if (destFilter && !r.returnDestinationCity.toLowerCase().includes(destFilter.toLowerCase())) return false;
      if (typeFilter !== 'all' && r.vehicle.vehicleType !== typeFilter) return false;
      if (minCapFilter > 0 && r.availableReturnCapacityKg < minCapFilter) return false;
      if (onlyRefrigerated && !r.vehicle.isRefrigerated) return false;
      return true;
    });
  }, [routes, originFilter, destFilter, typeFilter, minCapFilter, onlyRefrigerated]);

  const trackedTripsList = useMemo<TrackedTrip[]>(() => {
    const stageMap: Record<string, TrackedTrip['stage']> = {
      pickup_scheduled: 'Booked',
      picked_up: 'Picked Up',
      in_transit: 'In Transit',
      delivered: 'Delivered',
    };

    const list: TrackedTrip[] = [];
    if (trackedShipment) {
      const stopIds = resolveRouteStopIds(trackedShipment.pickupCity || 'Pokhara', trackedShipment.deliveryCity || 'Kathmandu');
      list.push({
        id: 'tracked-active',
        label: `${trackedShipment.cargoTitle || 'Produce'} · ${trackedShipment.pickupCity} → ${trackedShipment.deliveryCity}`,
        plateNumber: trackedShipment.trackingNumber || 'TRK-NP-2083',
        driverName: trackedShipment.operatorName || 'Dorje',
        routeStops: stopIds,
        estimatedTransitMinutes: trackedShipment.etaMinutes || stopIds.length * 140,
        estimatedArrivalLabel: trackedShipment.estimatedDeliveryAt || '16:30',
        approvalStatus: 'Approved',
        approvalSummary: `Last ping: ${trackedShipment.lastReportedCity}`,
        stage: stageMap[trackedShipment.currentStatus] || 'In Transit',
      });
    }

    for (const s of sampleShipments) {
      if (trackedShipment && s.trackingNumber === trackedShipment.trackingNumber) continue;
      const stopIds = resolveRouteStopIds(s.pickupCity || 'Pokhara', s.deliveryCity || 'Kathmandu');
      list.push({
        id: `sample-${s.trackingNumber}`,
        label: `${s.cargoTitle || 'Produce'} · ${s.pickupCity} → ${s.deliveryCity}`,
        plateNumber: s.trackingNumber,
        driverName: s.operatorName || 'Dorje',
        routeStops: stopIds,
        estimatedTransitMinutes: s.etaMinutes || stopIds.length * 140,
        estimatedArrivalLabel: s.estimatedDeliveryAt || '17:00',
        approvalStatus: s.hygieneVerified ? 'Approved' : 'Pending Approval',
        approvalSummary: `Last ping: ${s.lastReportedCity}`,
        stage: stageMap[s.currentStatus] || 'In Transit',
      });
    }

    for (const d of DEFAULT_DOBATO_TRIPS) {
      if (!list.some((item) => item.id === d.id)) {
        list.push(d);
      }
    }
    return list;
  }, [trackedShipment, sampleShipments]);

  const activeSingleTrip = useMemo(
    () => trackedTripsList.find((tr) => tr.id === selectedLiveTripId) || trackedTripsList[0],
    [trackedTripsList, selectedLiveTripId]
  );

  const focusedRouteTrip = useMemo<TrackedTrip | null>(() => {
    if (!focusedRoute) return null;
    const stopIds = resolveRouteStopIds(focusedRoute.returnOriginCity, focusedRoute.returnDestinationCity);
    return {
      id: `route-truck-${focusedRoute.id}`,
      label: `${focusedRoute.vehicle.makeModel} · ${focusedRoute.returnOriginCity} → ${focusedRoute.returnDestinationCity}`,
      plateNumber: focusedRoute.vehicle.registrationNumber,
      driverName: focusedRoute.company?.companyName || 'Dorje',
      routeStops: stopIds,
      estimatedTransitMinutes: Math.max(120, Math.round((focusedRoute.routeDistanceKm / 36) * 60)),
      estimatedArrivalLabel: focusedRoute.returnDepartureDate || 'Today',
      approvalStatus: 'Approved',
      approvalSummary: `${focusedRoute.availableReturnCapacityKg.toLocaleString()} kg open space`,
      stage: 'In Transit',
    };
  }, [focusedRoute]);

  const handleLookupTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingQuery.trim()) return;
    setTrackingLoading(true);
    setTrackingError('');
    try {
      const res = await fetch(`/api/shipments/${encodeURIComponent(trackingQuery.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tracking ID not found.');
      setTrackedShipment(data);
    } catch (err: any) {
      setTrackingError(err.message);
      setTrackedShipment(null);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleOpenProduceOrder = async (cargo: any) => {
    setOrderMessage('');
    if (!dbUser) {
      onNavigate('customer');
      return;
    }
    setOrderCargo(cargo);
    setOrderWeightKg(Math.min(cargo.weightKg, 500));
    setOrderOfferNpr(cargo.budgetNpr || 8500);
    try {
      const res = await fetch(`/api/matches/for-cargo/${cargo.id}`);
      const data = await res.json();
      const list = data.matches || [];
      setOrderMatches(list);
      if (list.length > 0) {
        setSelectedRouteId(list[0].route.id);
        setOrderOfferNpr(list[0].match.estimatedPriceNpr || cargo.budgetNpr);
      } else if (routes.length > 0) {
        setSelectedRouteId(routes[0].id);
      }
    } catch {
      setOrderMatches([]);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderCargo || !selectedRouteId) return;
    setOrderBusy(true);
    setOrderMessage('');
    try {
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          cargoRequestId: orderCargo.id,
          vehicleRouteId: selectedRouteId,
          bookedWeightKg: orderWeightKg,
          customerOfferNpr: orderOfferNpr,
          gateway: 'cash_on_delivery',
          notes: `Marketplace order for ${orderCargo.title}`,
        }),
      });
      setOrderCargo(null);
      setOrderMessage('Order placed! Track your truck live inside Customer Hub.');
      await onRefresh();
    } catch (err: any) {
      setOrderMessage(err?.message || 'Unable to place order.');
    } finally {
      setOrderBusy(false);
    }
  };

  const handleAiSummarize = async (cargo: any) => {
    setAiError('');
    setAiBusyId(cargo.id);
    try {
      const res = await fetch('/api/ai/summarize-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cargoId: cargo.id,
          contextText: `${cargo.title} (${cargo.weightKg}kg) from ${cargo.pickupCity} to ${cargo.deliveryCity}. Ripeness: ${cargo.ripenessPeriod}, Cold storage: ${cargo.coldStorageAvailable}, Anti-ripener: ${cargo.antiRipenerStatus}.`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI summary unavailable.');
      setAiSummaryMap((prev) => ({ ...prev, [cargo.id]: data.summary }));
    } catch (err: any) {
      setAiError(err?.message || 'AI summary failed.');
    } finally {
      setAiBusyId(null);
    }
  };

  const openSellerReviews = async (cargo: any) => {
    try {
      const res = await fetch(`/api/reviews/seller/${cargo.sellerId || cargo.customerId}`);
      const data = await res.json();
      setReviewsModal({
        sellerName: data.sellerName || cargo.sellerName || 'Verified Seller',
        ratingAvg: data.ratingAvg ?? cargo.sellerRatingAvg ?? 4.8,
        reviews: data.reviews || [],
      });
    } catch {
      setReviewsModal({
        sellerName: cargo.sellerName || 'Verified Seller',
        ratingAvg: cargo.sellerRatingAvg ?? 4.8,
        reviews: cargo.sellerReviews || [],
      });
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="surface-canopy has-grain p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 border border-[#EEF0E3]/25">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D3DB9E]">
            Fresh Harvest &amp; Return Trucks
          </span>
          <h1 className="font-masthead text-4xl sm:text-5xl text-[#EEF0E3] mt-1">
            Dobato Marketplace
          </h1>
        </div>

        <GlassSegmentedTabs
          layoutId="marketplace-tab"
          activeId={tab}
          onChange={setTab}
          items={[
            { id: 'cargo', label: `Produce (${cargoRequests.length})` },
            { id: 'vehicles', label: `Trucks (${routes.length})` },
            { id: 'tracking', label: 'Live Truck Map' },
          ]}
        />
      </div>

      {orderMessage && (
        <div className="p-4 rounded-[4px] bg-[#3E5530]/20 dark:bg-[#22332A] border border-[#3E5530]/40 dark:border-[#A7BB8B]/45 text-xs font-semibold text-[#1B2A1F] dark:text-[#D3DB9E] flex items-center justify-between gap-2">
          <span>{orderMessage}</span>
          <button
            type="button"
            onClick={() => onNavigate('customer')}
            className="underline text-[#3E5530] dark:text-[#EEF0E3] font-bold"
          >
            Open Customer Orders
          </button>
        </div>
      )}

      {aiError && (
        <div className="p-4 rounded-[4px] bg-[#6B4A2F]/15 dark:bg-[#6B4A2F]/35 border border-[#6B4A2F]/45 text-xs font-semibold text-[#6B4A2F] dark:text-[#D3DB9E]">
          {aiError}
        </div>
      )}

      <GlassViewTransition viewKey={tab}>
        {tab === 'cargo' && (
          <div data-tour="marketplace-cargo-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {cargoRequests.map((cargo, idx) => {
              const pDate = formatDualDate(cargo.pickupDate, lang);
              const ripenessLabel =
                RIPENESS_OPTIONS.find((r) => r.value === cargo.ripenessPeriod)?.label ||
                'Optimal Ripeness (2–4 days)';
              const antiRipenerLabel =
                ANTI_RIPENER_OPTIONS.find((a) => a.value === cargo.antiRipenerStatus)?.label ||
                'Chemical & Anti-Ripener Free';

              return (
                <motion.div
                  key={cargo.id}
                  data-tour={idx === 0 ? 'marketplace-first-lot' : undefined}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_IOS }}
                  className="surface-paper rounded-[4px] overflow-hidden flex flex-col justify-between group"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[#22332A] relative overflow-hidden border-b border-[#1B2A1F]/16 dark:border-[#EEF0E3]/18">
                      <img
                        src={
                          cargo.images?.[0]?.imageUrl ||
                          '/src/assets/images/cargo_mustang_apples_1796460405794.jpg'
                        }
                        alt={cargo.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {cargo.coldStorageAvailable && (
                          <span className="px-2 py-1 rounded-[2px] bg-[#111A14]/90 border border-[#A7BB8B]/45 text-[11px] font-semibold text-[#EEF0E3] inline-flex items-center gap-1">
                            <Snowflake className="w-3 h-3 text-[#D3DB9E]" />
                            Cold Storage
                          </span>
                        )}
                        <span className="px-2 py-1 rounded-[2px] bg-[#22332A]/95 border border-[#D3DB9E]/45 text-[11px] font-semibold text-[#D3DB9E] inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          {cargo.antiRipenerStatus === 'chemical_free' || cargo.antiRipenerStatus === 'organic_certified'
                            ? 'Chemical-Free'
                            : 'Disclosed'}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex items-center justify-between text-sm text-[#47584A] dark:text-[#C8D3B3]">
                        <span className="font-mono font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
                          {cargo.weightKg.toLocaleString()} kg
                        </span>
                        <span className="font-mono font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
                          NPR {cargo.unitPricePerKgNpr || 140}/kg
                        </span>
                      </div>

                      <h3 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3] leading-snug">
                        {cargo.title}
                      </h3>

                      <div className="text-sm text-[#47584A] dark:text-[#C8D3B3]">
                        <span className="font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                          {cargo.pickupCity} → {cargo.deliveryCity}
                        </span>
                      </div>

                      {/* Produce Quality & Handling Tags */}
                      <div className="glass-panel-subtle rounded-[3px] p-3 space-y-1.5 text-xs sm:text-sm">
                        <div className="flex justify-between gap-2">
                          <span className="text-[#47584A] dark:text-[#C8D3B3]">Ripeness</span>
                          <span className="font-semibold text-[#6B4A2F] dark:text-[#D3DB9E] text-right">
                            {ripenessLabel}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#47584A] dark:text-[#C8D3B3]">Safety</span>
                          <span className="font-semibold text-[#3E5530] dark:text-[#A7BB8B] text-right">
                            {antiRipenerLabel}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-[#47584A] dark:text-[#C8D3B3]">Pickup</span>
                          <span className="font-mono text-[#1B2A1F] dark:text-[#EEF0E3]">{pDate.ad}</span>
                        </div>
                      </div>

                      {/* AI Summary Output */}
                      {aiSummaryMap[cargo.id] ? (
                        <div className="p-3 rounded-[3px] bg-[#3E5530]/12 dark:bg-[#22332A] border border-[#3E5530]/35 dark:border-[#A7BB8B]/35 text-sm text-[#1B2A1F] dark:text-[#EEF0E3] leading-relaxed">
                          <div className="font-bold text-[#3E5530] dark:text-[#D3DB9E] mb-1 inline-flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI Brief</span>
                          </div>
                          <p>{aiSummaryMap[cargo.id]}</p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={aiBusyId === cargo.id}
                          onClick={() => handleAiSummarize(cargo)}
                          className="text-sm font-semibold text-[#3E5530] dark:text-[#D3DB9E] hover:underline inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>{aiBusyId === cargo.id ? 'Summarizing...' : 'AI Summary'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Seller Rating + Chat + Order */}
                  <div className="glass-panel-subtle border-x-0 border-b-0 rounded-none px-5 py-3.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-tour={idx === 0 ? 'seller-review-trigger' : undefined}
                      onClick={() => openSellerReviews(cargo)}
                      className="text-sm text-[#1B2A1F] dark:text-[#EEF0E3] hover:text-[#3E5530] dark:hover:text-[#D3DB9E] font-medium flex items-center gap-1.5 truncate"
                    >
                      <Star className="w-4 h-4 text-[#6B4A2F] dark:text-[#D3DB9E] fill-current shrink-0" />
                      <span className="font-mono font-bold tabular-nums">
                        {(cargo.sellerRatingAvg ?? 4.8).toFixed(1)}
                      </span>
                      <span className="truncate text-[#47584A] dark:text-[#C8D3B3] underline decoration-[#1B2A1F]/25 dark:decoration-[#EEF0E3]/25">
                        {cargo.sellerName}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(!dbUser || dbUser.id !== cargo.customerId) && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenChat({ cargoRequestId: cargo.id })}
                            title="Message seller"
                            className="p-2 glass-input hover:border-[#6A7F4B] rounded-[2px] text-[#3E5530] dark:text-[#D3DB9E]"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onStartVideoCall({
                                userId: cargo.sellerId || cargo.customerId,
                                name: cargo.sellerName || 'Yujash Pradhan',
                                roleLabel: 'Seller',
                              })
                            }
                            title="Video call seller"
                            className="p-2 glass-input hover:border-[#6A7F4B] rounded-[2px] text-[#3E5530] dark:text-[#D3DB9E]"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        data-tour={idx === 0 ? 'order-book-btn' : undefined}
                        onClick={() => handleOpenProduceOrder(cargo)}
                        className="btn-framed-primary py-2 px-3.5 text-sm whitespace-nowrap"
                      >
                        Order &amp; Book
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}

            {cargoRequests.length === 0 && (
              <div className="col-span-full surface-paper rounded-[4px] p-12 text-center">
                <Package className="w-8 h-8 text-[#47584A] dark:text-[#C8D3B3] mx-auto mb-2" />
                <div className="text-sm font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                  No open produce listings right now
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'vehicles' && (
          <div className="space-y-6">
            {/* Editorial Filter Bar */}
            <div className="surface-paper rounded-[4px] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
              <CitySelect label="Return Pickup City" value={originFilter} onChange={setOriginFilter} placeholder="Any origin" />
              <CitySelect label="Return Destination" value={destFilter} onChange={setDestFilter} placeholder="Any destination" />
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                  Vehicle Category
                </label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm min-h-[42px]"
                >
                  <option value="all">All Vehicle Types</option>
                  {VEHICLE_TYPES.map((vt) => (
                    <option key={vt.value} value={vt.value}>
                      {vt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                  Min Capacity (kg)
                </label>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={minCapFilter}
                  onChange={(e) => setMinCapFilter(Number(e.target.value) || 0)}
                  className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm font-mono tabular-nums min-h-[42px]"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pb-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyRefrigerated}
                    onChange={(e) => setOnlyRefrigerated(e.target.checked)}
                    className="rounded-[2px] border-[#1B2A1F]/25 dark:border-[#EEF0E3]/25 accent-[#3E5530]"
                  />
                  <span>Cold-Chain only</span>
                </label>
                {(originFilter || destFilter || typeFilter !== 'all' || minCapFilter > 0 || onlyRefrigerated) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOriginFilter('');
                      setDestFilter('');
                      setTypeFilter('all');
                      setMinCapFilter(0);
                      setOnlyRefrigerated(false);
                    }}
                    className="text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredRoutes.map((route) => {
                const dep = formatDualDate(route.returnDepartureDate, lang);
                const pctUsed = Math.min(
                  100,
                  Math.round(
                    ((route.vehicle.maxCapacityKg - route.availableReturnCapacityKg) /
                      Math.max(1, route.vehicle.maxCapacityKg)) *
                      100
                  )
                );
                const vehicleLabel =
                  VEHICLE_TYPES.find((v) => v.value === route.vehicle.vehicleType)?.label ||
                  route.vehicle.vehicleType;

                return (
                  <motion.div
                    key={route.id}
                    whileHover={{ y: -3 }}
                    transition={{ duration: 0.18, ease: EASE_OUT_IOS }}
                    className="surface-paper rounded-[4px] overflow-hidden flex flex-col justify-between group"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-[#22332A] relative overflow-hidden border-b border-[#1B2A1F]/16 dark:border-[#EEF0E3]/18">
                        <img
                          src={route.vehicle.photoUrl}
                          alt={`${route.vehicle.makeModel} ${route.vehicle.registrationNumber}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        {route.vehicle.isRefrigerated && (
                          <span className="absolute top-3 left-3 px-2 py-1 rounded-[2px] bg-[#111A14]/90 border border-[#D3DB9E]/45 text-[11px] font-semibold text-[#D3DB9E] inline-flex items-center gap-1">
                            <Snowflake className="w-3 h-3" />
                            Refrigerated
                          </span>
                        )}
                      </div>
                      <div className="p-5">
                        <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] font-medium">
                          <span>{vehicleLabel}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                            {route.vehicle.registrationNumber}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[#3E5530] dark:text-[#D3DB9E] font-semibold">Verified</span>
                        </div>

                        <h3 className="mt-2 font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                          Return: {route.returnOriginCity} → {route.returnDestinationCity}
                        </h3>
                        <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                          Outbound: {route.originCity} → {route.destinationCity} · {route.routeDistanceKm} km
                        </div>

                        <div className="mt-4 pt-4 border-t border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15 space-y-2 text-xs">
                          <div className="flex justify-between">
                            <span className="text-[#47584A] dark:text-[#C8D3B3]">Available Capacity</span>
                            <span className="font-mono font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
                              {route.availableReturnCapacityKg.toLocaleString()} /{' '}
                              {route.vehicle.maxCapacityKg.toLocaleString()} kg
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-[#1B2A1F]/12 dark:bg-[#EEF0E3]/12 rounded-[2px] overflow-hidden">
                            <div
                              className="h-full bg-[#3E5530] dark:bg-[#A7BB8B]"
                              style={{ width: `${100 - pctUsed}%` }}
                            />
                          </div>
                          <div className="flex justify-between pt-1">
                            <span className="text-[#47584A] dark:text-[#C8D3B3]">Departure</span>
                            <span className="font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">{dep.ad}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#47584A] dark:text-[#C8D3B3]">Rate</span>
                            <span className="font-mono font-bold text-[#1B2A1F] dark:text-[#EEF0E3] tabular-nums">
                              {route.pricingModel === 'per_kg'
                                ? `NPR ${route.ratePerKgNpr}/kg`
                                : formatNpr(route.fixedPriceNpr)}{' '}
                              {route.isNegotiable ? '· Negotiable' : '· Fixed'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="glass-panel-subtle border-x-0 border-b-0 rounded-none px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm text-[#1B2A1F] dark:text-[#EEF0E3] font-medium flex items-center gap-1 truncate">
                        <Star className="w-4 h-4 text-[#6B4A2F] dark:text-[#D3DB9E] fill-current shrink-0" />
                        <span className="font-mono font-bold tabular-nums">
                          {route.vehicle.ratingAvg ? route.vehicle.ratingAvg.toFixed(1) : '4.8'}
                        </span>
                        <span className="truncate text-[#47584A] dark:text-[#C8D3B3]">
                          · {route.company?.companyName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setFocusedRoute(route)}
                          title="Track this truck live"
                          className="glass-input px-2.5 py-2 hover:border-[#6A7F4B] rounded-[2px] text-[#3E5530] dark:text-[#D3DB9E] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Track Live</span>
                        </button>
                        {(!dbUser || dbUser.id !== route.operatorId) && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenChat({ vehicleRouteId: route.id })}
                              title="Text driver"
                              className="p-2 glass-input hover:border-[#6A7F4B] rounded-[2px] text-[#3E5530] dark:text-[#D3DB9E]"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onStartVideoCall({
                                  userId: route.operatorId,
                                  name: route.company?.companyName || 'Dorje',
                                  roleLabel: 'Driver',
                                })
                              }
                              title="Video call driver"
                              className="p-2 glass-input hover:border-[#6A7F4B] rounded-[2px] text-[#3E5530] dark:text-[#D3DB9E]"
                            >
                              <Video className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate('customer')}
                          className="btn-framed-primary py-1.5 px-3 text-xs whitespace-nowrap"
                        >
                          Book
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {filteredRoutes.length === 0 && (
              <div className="surface-paper rounded-[4px] p-12 text-center">
                <Truck className="w-8 h-8 text-[#47584A] dark:text-[#C8D3B3] mx-auto mb-2" />
                <div className="text-sm font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">No matching vehicles</div>
              </div>
            )}
          </div>
        )}

        {tab === 'tracking' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div data-tour="marketplace-tracking-panel" className="lg:col-span-5 space-y-5">
              <form onSubmit={handleLookupTracking} className="surface-paper rounded-[4px] p-5 space-y-3">
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3]">
                  Tracking Number
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={trackingQuery}
                    onChange={(e) => setTrackingQuery(e.target.value)}
                    placeholder="TRK-NP-2083-1042"
                    className="glass-input flex-1 px-3 py-2 rounded-[3px] text-sm font-mono uppercase"
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    disabled={trackingLoading}
                    className="btn-framed-primary py-2 px-4 text-xs whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Track</span>
                  </motion.button>
                </div>
                {trackingError && <p className="text-xs font-semibold text-red-600 dark:text-red-300">{trackingError}</p>}
              </form>

              {trackedShipment && (
                <div className="surface-paper rounded-[4px] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                    <div>
                      <div className="font-mono text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                        {trackedShipment.trackingNumber}
                      </div>
                      <h3 className="font-editorial text-lg text-[#1B2A1F] dark:text-[#EEF0E3] mt-0.5">
                        {trackedShipment.cargoTitle}
                      </h3>
                      <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                        {trackedShipment.pickupCity} → {trackedShipment.deliveryCity}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E] uppercase">
                      {String(trackedShipment.currentStatus).replace('_', ' ')}
                    </span>
                  </div>

                  {/* Hygiene + Interval Ping + ETA summary */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="glass-panel-subtle p-3 rounded-[3px]">
                      <div className="text-[#47584A] dark:text-[#C8D3B3]">Last Ping Location</div>
                      <div className="font-bold text-[#1B2A1F] dark:text-[#EEF0E3] mt-0.5">
                        {trackedShipment.lastReportedCity}
                      </div>
                    </div>
                    <div className="glass-panel-subtle p-3 rounded-[3px]">
                      <div className="text-[#47584A] dark:text-[#C8D3B3]">Live ETA</div>
                      <div className="font-mono font-bold text-[#3E5530] dark:text-[#D3DB9E] mt-0.5 tabular-nums">
                        {trackedShipment.etaMinutes ? `${trackedShipment.etaMinutes} mins` : trackedShipment.estimatedDeliveryAt}
                      </div>
                    </div>
                  </div>

                  {trackedShipment.hygieneVerified && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-[3px] bg-[#3E5530]/15 dark:bg-[#22332A] border border-[#3E5530]/35 dark:border-[#A7BB8B]/35 text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Pre-Trip Transfer Hygiene Verified</span>
                    </div>
                  )}

                  {/* Built-in Driver Text, Video Call & Emergency Contact */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenChat({ bookingId: trackedShipment.bookingId })}
                      className="flex-1 py-2 px-3 rounded-[2px] glass-input hover:border-[#6A7F4B] text-xs font-semibold text-[#1B2A1F] dark:text-[#EEF0E3] inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#3E5530] dark:text-[#D3DB9E]" />
                      <span>Text Driver</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onStartVideoCall({
                          userId: trackedShipment.operatorId || 2,
                          name: trackedShipment.operatorName || 'Dobato Driver',
                          roleLabel: 'Driver',
                        })
                      }
                      className="flex-1 btn-framed-primary py-2 px-3 text-xs"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Video Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenHelp}
                      className="py-2 px-3 rounded-[2px] bg-[#6B4A2F] hover:bg-[#573B24] border border-[#EEF0E3]/25 text-[#EEF0E3] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D3DB9E]" />
                      <span>SOS</span>
                    </button>
                  </div>

                  <div className="pt-3 border-t border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
                    <div className="text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-3">Ping Timeline</div>
                    <div className="space-y-2.5 max-h-56 overflow-y-auto">
                      {(trackedShipment.updates || []).map((u: any) => (
                        <div
                          key={u.id}
                          className="text-xs border-b border-[#1B2A1F]/12 dark:border-[#EEF0E3]/12 pb-2 last:border-b-0"
                        >
                          <div className="flex items-center justify-between font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                            <span className="capitalize">
                              {String(u.status).replace('_', ' ')} · {u.locationName}
                            </span>
                            <span className="font-mono text-[11px] text-[#47584A] dark:text-[#C8D3B3]">
                              {new Date(u.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-[#47584A] dark:text-[#C8D3B3] mt-0.5">{u.notes}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-4">
              {/* Individual Live Truck Selector & Single/All View Toggle */}
              <div className="surface-paper rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {trackedTripsList.map((trip) => {
                    const isSelected = activeSingleTrip?.id === trip.id;
                    return (
                      <button
                        key={trip.id}
                        type="button"
                        onClick={() => setSelectedLiveTripId(trip.id)}
                        className={`px-3 py-1.5 rounded-[2px] text-sm font-semibold transition-colors border ${
                          isSelected
                            ? 'bg-[#22332A] text-[#D3DB9E] border-[#22332A]'
                            : 'glass-input text-[#1B2A1F] dark:text-[#EEF0E3]'
                        }`}
                      >
                        {trip.plateNumber}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSingleFocusMode((v) => !v)}
                  className="px-3 py-1.5 rounded-[2px] text-sm font-bold border border-[#3E5530]/40 bg-[#3E5530]/15 text-[#3E5530] dark:text-[#D3DB9E]"
                >
                  {singleFocusMode ? 'View: Single Truck' : 'View: All Trucks'}
                </button>
              </div>

              <LiveTruckMap
                stops={NEPAL_MAP_STOPS}
                segments={NEPAL_MAP_SEGMENTS}
                trips={singleFocusMode && activeSingleTrip ? [activeSingleTrip] : trackedTripsList}
                activeTripId={activeSingleTrip?.id || 'trip-pkr-ktm'}
                onSelectTrip={setSelectedLiveTripId}
                elapsedSec={elapsedSec}
                speedMultiplier={speedMultiplier}
                onToggleSpeed={onToggleSpeed}
                isPlaying={isPlaying}
                onTogglePlay={onTogglePlay}
                pingIntervalMinutes={trackedShipment?.pingIntervalMinutes || 3}
                lastPingAt={trackedShipment?.lastPingAt}
                nextPingAt={trackedShipment?.nextPingAt}
                etaMinutes={trackedShipment?.etaMinutes}
                heightClass="h-[480px]"
              />
            </div>
          </div>
        )}
      </GlassViewTransition>

      {/* Order & Book Produce Modal */}
      <GlassModal open={Boolean(orderCargo)} onClose={() => setOrderCargo(null)} maxWidthClass="max-w-lg">
        {orderCargo && (
          <form onSubmit={handleSubmitOrder} className="p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E]">
                  Direct Produce Order &amp; Freight
                </div>
                <h3 className="font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3] mt-0.5">
                  {orderCargo.title}
                </h3>
                <div className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                  {orderCargo.pickupCity} → {orderCargo.deliveryCity} · Seller: {orderCargo.sellerName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderCargo(null)}
                className="text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]"
              >
                Close
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                Select Verified Transport Truck
              </label>
              <select
                value={selectedRouteId}
                onChange={(e) => setSelectedRouteId(Number(e.target.value))}
                className="glass-input w-full px-3 py-2.5 rounded-[3px] text-sm"
              >
                {(orderMatches.length > 0 ? orderMatches.map((m) => m.route) : routes).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.vehicle.makeModel} ({r.vehicle.registrationNumber}) · {r.returnOriginCity} → {r.returnDestinationCity} ·{' '}
                    {r.availableReturnCapacityKg} kg open
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                  Order Weight (kg)
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  max={orderCargo.weightKg}
                  value={orderWeightKg}
                  onChange={(e) => setOrderWeightKg(Number(e.target.value) || 50)}
                  className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1">
                  Offer Total (NPR)
                </label>
                <input
                  type="number"
                  required
                  min={500}
                  value={orderOfferNpr}
                  onChange={(e) => setOrderOfferNpr(Number(e.target.value) || 1000)}
                  className="glass-input w-full px-3 py-2 rounded-[3px] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOrderCargo(null)}
                className="px-4 py-2 text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]"
              >
                Cancel
              </button>
              <button type="submit" disabled={orderBusy || !selectedRouteId} className="btn-framed-primary py-2 px-5 text-xs">
                {orderBusy ? 'Confirming...' : 'Place Order'}
              </button>
            </div>
          </form>
        )}
      </GlassModal>

      {/* Seller Reviews Modal */}
      <GlassModal open={Boolean(reviewsModal)} onClose={() => setReviewsModal(null)} maxWidthClass="max-w-md">
        {reviewsModal && (
          <div className="p-6 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
              <div>
                <h3 className="font-editorial text-xl text-[#1B2A1F] dark:text-[#EEF0E3]">
                  {reviewsModal.sellerName}
                </h3>
                <div className="flex items-center gap-1.5 text-xs text-[#6B4A2F] dark:text-[#D3DB9E] mt-0.5 font-mono font-bold tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>{reviewsModal.ratingAvg.toFixed(1)} Seller Rating</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewsModal(null)}
                className="text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]"
              >
                Close
              </button>
            </div>

            {reviewsModal.reviews.length === 0 ? (
              <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] py-4 text-center">
                No written reviews yet.
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto">
                {reviewsModal.reviews.map((rev: any) => (
                  <div key={rev.id} className="glass-panel-subtle rounded-[3px] p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1B2A1F] dark:text-[#EEF0E3]">{rev.reviewerName}</span>
                      <span className="font-mono text-[#3E5530] dark:text-[#D3DB9E] font-bold">{rev.rating}/5 ★</span>
                    </div>
                    <p className="text-xs text-[#47584A] dark:text-[#C8D3B3]">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </GlassModal>

      {/* Individual Live Truck Tracking Modal from Verified Trucks */}
      <GlassModal
        open={Boolean(focusedRoute && focusedRouteTrip)}
        onClose={() => setFocusedRoute(null)}
        maxWidthClass="max-w-4xl"
      >
        {focusedRoute && focusedRouteTrip && (
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
              <div>
                <div className="text-sm font-bold text-[#3E5530] dark:text-[#D3DB9E] uppercase tracking-wider">
                  Individual Live Truck Tracking
                </div>
                <h3 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3] mt-0.5">
                  {focusedRoute.vehicle.makeModel} · {focusedRoute.vehicle.registrationNumber}
                </h3>
                <div className="text-sm text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                  {focusedRoute.company?.companyName} · {focusedRoute.returnOriginCity} →{' '}
                  {focusedRoute.returnDestinationCity} · {focusedRoute.availableReturnCapacityKg.toLocaleString()} kg open
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const r = focusedRoute;
                    setFocusedRoute(null);
                    onStartVideoCall({
                      userId: r.operatorId,
                      name: r.company?.companyName || 'Dorje',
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
                  onClick={() => setFocusedRoute(null)}
                  className="p-2 rounded-[2px] glass-input text-[#47584A] dark:text-[#C8D3B3]"
                  aria-label="Close live truck modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="surface-forest p-4 rounded-[4px]">
              <LiveTruckMap
                stops={NEPAL_MAP_STOPS}
                segments={NEPAL_MAP_SEGMENTS}
                trips={[focusedRouteTrip]}
                activeTripId={focusedRouteTrip.id}
                onSelectTrip={() => {}}
                elapsedSec={elapsedSec}
                speedMultiplier={speedMultiplier}
                onToggleSpeed={onToggleSpeed}
                isPlaying={isPlaying}
                onTogglePlay={onTogglePlay}
                pingIntervalMinutes={3}
                heightClass="h-[420px]"
              />
            </div>
          </div>
        )}
      </GlassModal>
    </div>
  );
};
