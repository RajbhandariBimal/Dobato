import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Calculator, HelpCircle, Mail, Map, Phone, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { estimateTransportPrice, RouteCandidate } from '../shared/matchingEngine';
import {
  FEATURED_CORRIDORS,
  formatDualDate,
  formatNpr,
  TRANSLATIONS,
  TRUST_SUPPORT_CONTACT,
  VEHICLE_TYPES,
} from '../shared/nepalData';
import { CitySelect } from './CitySelect';
import { LiveTruckMap } from './LiveTruckMap';
import { EASE_OUT_IOS, GlassSegmentedTabs } from './GlassUI';
import { DEFAULT_DOBATO_TRIPS, NEPAL_MAP_SEGMENTS, NEPAL_MAP_STOPS } from '../shared/routeTracking';

export interface MarketplaceStats {
  activeReturnRoutes: number;
  totalAvailableCapacityKg: number;
  openCargoRequests: number;
  verifiedOperators: number;
  completedDeliveries: number;
  totalBookings: number;
}

interface LandingViewProps {
  routes: RouteCandidate[];
  stats: MarketplaceStats;
  onNavigate: (view: 'landing' | 'marketplace' | 'seller' | 'operator' | 'customer' | 'chat') => void;
  elapsedSec: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speedMultiplier: number;
  onToggleSpeed: () => void;
  activeTripId: string;
  onSelectTrip: (tripId: string) => void;
  onOpenHelp: () => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  routes,
  stats,
  onNavigate,
  elapsedSec,
  isPlaying,
  onTogglePlay,
  speedMultiplier,
  onToggleSpeed,
  activeTripId,
  onSelectTrip,
  onOpenHelp,
}) => {
  const { lang, setLang, dbUser, switchRole } = useAuth();
  const t = TRANSLATIONS[lang];

  const [pickupCity, setPickupCity] = useState('Pokhara');
  const [deliveryCity, setDeliveryCity] = useState('Kathmandu');
  const [weightKg, setWeightKg] = useState(1500);
  const [vehicleType, setVehicleType] = useState('medium_truck');
  const [urgent, setUrgent] = useState(false);
  const [requiresRefrigeration, setRequiresRefrigeration] = useState(false);
  const [previewMatches, setPreviewMatches] = useState<Array<{ route: RouteCandidate; match: any }> | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [selectedCorridorIdx, setSelectedCorridorIdx] = useState(0);

  const estimate = useMemo(
    () =>
      estimateTransportPrice({
        originCity: pickupCity,
        destinationCity: deliveryCity,
        weightKg,
        vehicleType,
        urgent,
      }),
    [pickupCity, deliveryCity, weightKg, vehicleType, urgent]
  );

  const runLiveMatchPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setPreviewLoading(true);
    try {
      const res = await fetch('/api/matches/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupCity,
          deliveryCity,
          weightKg,
          volumeM3: Math.max(1, Math.round((weightKg / 240) * 10) / 10),
          pickupDate: '2026-12-08',
          deliveryDeadline: '2026-12-10',
          budgetNpr: Math.round(estimate.estimatedNpr * 1.1),
          requiresRefrigeration,
        }),
      });
      const data = await res.json();
      setPreviewMatches(data.matches || []);
    } catch {
      setPreviewMatches([]);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleOpenRoleWorkspace = async (role: 'seller' | 'operator' | 'customer') => {
    if (!dbUser) {
      onNavigate('marketplace');
      return;
    }
    if (dbUser.role !== role) {
      await switchRole(role);
    }
    onNavigate(role);
  };

  const corridorTripMap: Record<number, string> = {
    0: 'trip-pkr-ktm',
    1: 'trip-cht-ktm',
    2: 'trip-btw-ktm',
    3: 'trip-brt-ktm',
  };

  const corridorColors = ['#A7BB8B', '#D3DB9E', '#C9C98A', '#6A7F4B'];

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6">
      <div className="panel-grid">
        {/* 1. CANOPY HERO PANEL (span-12) */}
        <section className="col-span-4 md:col-span-8 lg:col-span-12 surface-canopy has-grain p-6 md:p-10 lg:p-14 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EEF0E3]/25 pb-4">
            <span className="text-sm font-semibold text-[#D3DB9E]">{t.tagline}</span>
            <GlassSegmentedTabs
              layoutId="landing-lang-toggle"
              activeId={lang}
              onChange={(next) => setLang(next)}
              items={[
                { id: 'en', label: 'English' },
                { id: 'ne', label: 'नेपाली' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <h1 className="font-masthead text-5xl sm:text-6xl text-[#EEF0E3] leading-[0.96]">
                {t.heroHeadline}
              </h1>
              <p className="font-editorial font-light text-xl sm:text-2xl text-[#EEF0E3]/90 leading-relaxed max-w-xl">
                {t.heroSubtitle}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('marketplace')}
                  className="btn-framed-light whitespace-nowrap shrink-0"
                >
                  <span>{t.findTransport}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenRoleWorkspace('operator')}
                  className="px-5 py-2.5 rounded-[2px] border border-[#EEF0E3]/55 text-[#EEF0E3] hover:bg-[#EEF0E3]/12 text-base font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {t.listVehicle}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative aspect-video rounded-[2px] overflow-hidden border border-[#EEF0E3]/50 bg-[#111A14] shadow-2xl">
                <img
                  src="/src/assets/images/hero_nepal_highway_truck_1796460406038.jpg"
                  alt="Commercial cargo truck traveling Nepal highway"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111A14]/85 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 px-4 py-2.5 rounded-[2px] bg-[#111A14]/85 border border-[#EEF0E3]/25 text-[#EEF0E3] flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">
                    Pokhara ↔ Kathmandu · Cold-Chain Return Freight
                  </span>
                  <span className="tabular-nums font-bold text-[#D3DB9E] shrink-0">NPR 500 Bonus</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#EEF0E3]/25">
            {[
              { label: 'Active Routes', value: stats.activeReturnRoutes },
              { label: 'Open Capacity', value: `${stats.totalAvailableCapacityKg.toLocaleString()} kg` },
              { label: 'Produce Lots', value: stats.openCargoRequests },
              { label: 'Drivers', value: stats.verifiedOperators },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-[#111A14]/35 border border-[#EEF0E3]/22 rounded-[2px] p-4"
              >
                <div className="text-sm text-[#C8D3B3]">{item.label}</div>
                <div className="mt-1 font-editorial text-2xl sm:text-3xl tabular-nums text-[#EEF0E3]">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. TWO-COLUMN SPLIT: Corridor Ledger (span-5, surface-mist) + Live Animated Map (span-7, surface-forest) */}
        <section
          id="how-it-works"
          className="col-span-4 md:col-span-4 lg:col-span-5 surface-mist p-6 lg:p-8 flex flex-col justify-between space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#3E5530]">Live Highway Corridors</div>
              <h2 className="font-editorial text-2xl sm:text-3xl text-[#1B2A1F] mt-0.5">
                Nepal Return Routes
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('marketplace')}
              className="text-sm font-bold text-[#1B2A1F] hover:text-[#3E5530] inline-flex items-center gap-1 underline underline-offset-4"
            >
              <Map className="w-4 h-4" />
              <span>Marketplace</span>
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {FEATURED_CORRIDORS.map((c, idx) => {
              const matchingRoutesCount = routes.filter(
                (r) =>
                  (r.returnOriginCity === c.from && r.returnDestinationCity === c.to) ||
                  (r.returnOriginCity === c.to && r.returnDestinationCity === c.from)
              ).length;
              const isSelected = idx === selectedCorridorIdx;
              return (
                <button
                  key={`${c.from}-${c.to}`}
                  type="button"
                  onClick={() => {
                    setSelectedCorridorIdx(idx);
                    if (corridorTripMap[idx]) {
                      onSelectTrip(corridorTripMap[idx]);
                    }
                  }}
                  style={{
                    borderLeftWidth: '4px',
                    borderLeftColor: corridorColors[idx % corridorColors.length],
                  }}
                  className={`w-full text-left p-4 rounded-[2px] border transition-colors flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#22332A] text-[#EEF0E3] border-[#22332A]'
                      : 'bg-[#EEF0E3]/80 text-[#1B2A1F] border-[#1B2A1F]/18 hover:bg-[#EEF0E3]'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-base">
                      {c.from} ↔ {c.to}
                    </div>
                    <div className={`text-sm mt-0.5 ${isSelected ? 'text-[#C8D3B3]' : 'text-[#47584A]'}`}>
                      {c.highway} · {c.distanceKm} km · ~{c.estHours} hrs
                    </div>
                  </div>
                  <div
                    className={`tabular-nums text-sm font-bold shrink-0 ${
                      isSelected ? 'text-[#D3DB9E]' : 'text-[#3E5530]'
                    }`}
                  >
                    {matchingRoutesCount} active
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="col-span-4 md:col-span-4 lg:col-span-7 surface-forest has-grain p-4 sm:p-6">
          <LiveTruckMap
            stops={NEPAL_MAP_STOPS}
            segments={NEPAL_MAP_SEGMENTS}
            trips={DEFAULT_DOBATO_TRIPS}
            activeTripId={activeTripId}
            onSelectTrip={onSelectTrip}
            elapsedSec={elapsedSec}
            speedMultiplier={speedMultiplier}
            onToggleSpeed={onToggleSpeed}
            isPlaying={isPlaying}
            onTogglePlay={onTogglePlay}
            pingIntervalMinutes={3}
            heightClass="h-[430px]"
          />
        </section>

        {/* 3. FREIGHT ESTIMATOR (span-5, surface-paper) + MATCHING VEHICLES LEDGER (span-7, surface-paper) */}
        <section
          id="calculator"
          className="col-span-4 md:col-span-4 lg:col-span-5 surface-paper p-6 lg:p-8"
        >
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E] mb-1">
            <Calculator className="w-4 h-4" />
            <span>Price Estimator</span>
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl text-[#1B2A1F] dark:text-[#EEF0E3]">
            Estimate Freight &amp; Match Trucks
          </h2>

          <form onSubmit={runLiveMatchPreview} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CitySelect label="Pickup City" value={pickupCity} onChange={setPickupCity} />
              <CitySelect label="Delivery City" value={deliveryCity} onChange={setDeliveryCity} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  min={50}
                  max={30000}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 50)}
                  className="glass-input w-full px-3 py-2.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
                  Vehicle Type
                </label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                  className="glass-input w-full px-3 py-2.5 text-sm"
                >
                  {VEHICLE_TYPES.map((vt) => (
                    <option key={vt.value} value={vt.value}>
                      {vt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={urgent}
                  onChange={(e) => setUrgent(e.target.checked)}
                />
                <span>Urgent (+15%)</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={requiresRefrigeration}
                  onChange={(e) => setRequiresRefrigeration(e.target.checked)}
                />
                <span>Refrigerated</span>
              </label>
            </div>

            <div className="glass-panel-subtle p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3]">
                  Estimated Rate
                </span>
                <span className="font-editorial text-2xl tabular-nums text-[#3E5530] dark:text-[#D3DB9E]">
                  {formatNpr(estimate.estimatedNpr)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-[#47584A] dark:text-[#C8D3B3]">
                <span className="tabular-nums">{estimate.distanceKm} km</span>
                <span className="tabular-nums">~NPR {estimate.baseRatePerKg}/kg</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={previewLoading}
              className="btn-framed-primary w-full disabled:opacity-60"
            >
              {previewLoading ? 'Searching...' : 'Find Compatible Vehicles'}
            </button>
          </form>
        </section>

        <section className="col-span-4 md:col-span-4 lg:col-span-7 surface-paper p-6 lg:p-8 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-4 border-b border-[#1B2A1F]/18 dark:border-[#EEF0E3]/20">
            <h3 className="font-editorial text-2xl text-[#1B2A1F] dark:text-[#EEF0E3]">
              Matching Return Vehicles
            </h3>
            <span className="tabular-nums text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E]">
              {pickupCity} → {deliveryCity}
            </span>
          </div>

          {previewMatches === null ? (
            <div className="py-16 text-center space-y-2">
              <Truck className="w-8 h-8 text-[#47584A] dark:text-[#C8D3B3] mx-auto" />
              <div className="font-editorial text-xl">
                Run estimator to preview compatible trucks
              </div>
            </div>
          ) : previewMatches.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="text-sm font-semibold">No exact return vehicles found right now</div>
              <button
                type="button"
                onClick={() => handleOpenRoleWorkspace('seller')}
                className="btn-framed-primary text-xs"
              >
                List Produce Request
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {previewMatches.map(({ route, match }) => {
                const dep = formatDualDate(route.returnDepartureDate, lang);
                return (
                  <motion.div
                    key={route.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_IOS }}
                    className="glass-panel-subtle p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold">
                          {route.vehicle.makeModel} ·{' '}
                          <span className="text-[#3E5530] dark:text-[#D3DB9E]">
                            {route.vehicle.registrationNumber}
                          </span>
                        </div>
                        <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-1">
                          {route.company?.companyName} · {route.returnOriginCity} →{' '}
                          {route.returnDestinationCity} · {dep.ad}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-editorial text-lg font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums">
                          {match.score}% Match
                        </div>
                        <div className="text-xs font-semibold tabular-nums">
                          {formatNpr(match.estimatedPriceNpr)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-[#1B2A1F]/14 dark:border-[#EEF0E3]/15 flex items-center justify-between gap-3 text-xs">
                      <span className="tabular-nums text-[#47584A] dark:text-[#C8D3B3]">
                        {route.availableReturnCapacityKg.toLocaleString()} kg open
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('marketplace')}
                        className="font-semibold text-[#3E5530] dark:text-[#D3DB9E] hover:underline"
                      >
                        Book Space →
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. UNDERSTORY TRUST, SUPPORT & LARGE-FONT EMAIL FOOTER (span-12) */}
        <footer className="col-span-4 md:col-span-8 lg:col-span-12 surface-understory has-grain p-6 lg:p-10 space-y-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-[#EEF0E3]/25">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D3DB9E]">
                <Mail className="w-4 h-4" />
                <span>Dobato Trust &amp; Customer Care</span>
              </div>
              <div className="mt-1.5 font-editorial text-2xl sm:text-4xl font-normal tracking-wide text-[#EEF0E3] break-all">
                {TRUST_SUPPORT_CONTACT.email}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="px-3.5 py-2 rounded-[2px] bg-[#111A14]/55 border border-[#EEF0E3]/25 tabular-nums text-[#EEF0E3] inline-flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#D3DB9E]" />
                <span>{TRUST_SUPPORT_CONTACT.customerCarePhone}</span>
              </div>
              <button
                type="button"
                onClick={onOpenHelp}
                className="btn-framed-light text-xs"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Help &amp; Emergency SOS</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[#EEF0E3]/85">
            <div className="flex items-center gap-3">
              <span className="font-masthead text-xl text-[#EEF0E3]">DOBATO</span>
              <span>· {t.tagline}</span>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-semibold">
              <button type="button" onClick={() => onNavigate('marketplace')} className="hover:text-[#D3DB9E]">
                Marketplace
              </button>
              <button type="button" onClick={() => handleOpenRoleWorkspace('seller')} className="hover:text-[#D3DB9E]">
                Seller
              </button>
              <button type="button" onClick={() => handleOpenRoleWorkspace('operator')} className="hover:text-[#D3DB9E]">
                Operator
              </button>
              <button type="button" onClick={() => handleOpenRoleWorkspace('customer')} className="hover:text-[#D3DB9E]">
                Customer
              </button>
              <span className="opacity-70">&copy; {new Date().getFullYear()} Dobato</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
