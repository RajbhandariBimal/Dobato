/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, Compass, Gauge, Navigation, Pause, Play, Radio, RotateCcw } from 'lucide-react';
import {
  buildRouteCoordinates,
  computeLiveTruckPosition,
  fetchOsrmRoadPath,
  LatLng,
  LiveTruckPosition,
  RouteSegment,
  RouteStop,
  TrackedTrip,
} from '../shared/routeTracking';
import { NepalRouteMap } from './NepalRouteMap';

interface LiveTruckMapProps {
  stops: RouteStop[];
  segments: RouteSegment[];
  trips: TrackedTrip[];
  activeTripId: string;
  onSelectTrip: (tripId: string) => void;
  elapsedSec: number;
  speedMultiplier: number;
  onToggleSpeed: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  pingIntervalMinutes?: number;
  lastPingAt?: string | Date | null;
  nextPingAt?: string | Date | null;
  etaMinutes?: number | null;
  heightClass?: string;
}

const HAS_MAPS_KEY = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

function usePingCountdown(nextPingAt?: string | Date | null, intervalMinutes = 3): string {
  const [countdown, setCountdown] = useState('02:45');

  useEffect(() => {
    const update = () => {
      if (nextPingAt) {
        const diffMs = new Date(nextPingAt).getTime() - Date.now();
        if (diffMs > 0) {
          const totalSec = Math.floor(diffMs / 1000);
          const mins = Math.floor(totalSec / 60);
          const secs = totalSec % 60;
          setCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
          return;
        }
      }
      // Rolling deterministic cycle synced to clock within intervalMinutes
      const cycleSec = intervalMinutes * 60;
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = cycleSec - (nowSec % cycleSec);
      const mins = Math.floor(rem / 60);
      const secs = rem % 60;
      setCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [nextPingAt, intervalMinutes]);

  return countdown;
}

function TruckPointGlyph({
  headingDeg,
  isActive,
  isApproved,
}: {
  headingDeg: number;
  isActive: boolean;
  isApproved: boolean;
}) {
  const fill = isApproved ? '#10b981' : '#f59e0b';
  const stroke = isActive ? '#ffffff' : '#070d0b';
  const cab = '#f59e0b';

  return (
    <div
      className={`relative flex items-center justify-center transition-transform duration-150 ${
        isActive ? 'scale-110' : 'scale-95 opacity-90 hover:scale-105'
      }`}
      style={{ transform: `rotate(${headingDeg}deg)` }}
    >
      {isActive && (
        <span
          className="absolute inset-0 -m-1.5 rounded-full border-2 border-emerald-400/60 bg-emerald-400/20"
          aria-hidden="true"
        />
      )}
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-md">
        <circle cx="18" cy="18" r="15" fill={fill} stroke={stroke} strokeWidth="2.5" />
        <rect x="13" y="13" width="10" height="14" rx="2" fill="#070d0b" />
        <path d="M13.5 10.5C13.5 8.8 14.8 7.5 16.5 7.5H19.5C21.2 7.5 22.5 8.8 22.5 10.5V13.5H13.5V10.5Z" fill={cab} />
        <path d="M18 4.8L20.6 7.5H15.4L18 4.8Z" fill="#ffffff" />
      </svg>
    </div>
  );
}

function RoutePolylines({
  trips,
  segments,
  stopLookup,
  roadPathsByKey,
  activeTripId,
}: {
  trips: TrackedTrip[];
  segments: RouteSegment[];
  stopLookup: Record<string, RouteStop>;
  roadPathsByKey: Record<string, LatLng[]>;
  activeTripId: string;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    if (!map || !mapsLib) return;

    const created: google.maps.Polyline[] = [];
    trips.forEach((trip) => {
      const key = trip.routeStops.join('->');
      const path = roadPathsByKey[key] || buildRouteCoordinates(trip.routeStops, segments, stopLookup);
      if (path.length < 2) return;
      const isActive = trip.id === activeTripId;

      if (isActive) {
        created.push(
          new mapsLib.Polyline({
            path,
            map,
            strokeColor: '#052e23',
            strokeOpacity: 0.45,
            strokeWeight: 8,
            geodesic: true,
            zIndex: 9,
          })
        );
      }

      created.push(
        new mapsLib.Polyline({
          path,
          map,
          strokeColor: isActive ? '#10b981' : '#64748b',
          strokeOpacity: isActive ? 0.95 : 0.45,
          strokeWeight: isActive ? 4.5 : 2.5,
          geodesic: true,
          zIndex: isActive ? 10 : 4,
        })
      );
    });

    polylinesRef.current = created;
    return () => {
      created.forEach((p) => p.setMap(null));
    };
  }, [map, mapsLib, trips, segments, stopLookup, roadPathsByKey, activeTripId]);

  return null;
}

function CameraController({
  activePos,
  activeTripId,
  followTruck,
  is3D,
  onUserDrag,
}: {
  activePos: LiveTruckPosition | undefined;
  activeTripId: string;
  followTruck: boolean;
  is3D: boolean;
  onUserDrag: () => void;
}) {
  const map = useMap();
  const lastPanAtRef = useRef<number>(0);

  useEffect(() => {
    if (!map) return;
    map.setTilt(is3D ? 45 : 0);
    if (is3D) map.setZoom(Math.max(map.getZoom() || 9, 10));
    else map.setHeading(0);
  }, [map, is3D]);

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragstart', onUserDrag);
    return () => listener.remove();
  }, [map, onUserDrag]);

  useEffect(() => {
    if (!map || !activePos || activePos.pathCoords.length < 2) return;
    const bounds = new google.maps.LatLngBounds();
    activePos.pathCoords.forEach((pt: LatLng) => bounds.extend(pt));
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
  }, [map, activeTripId]);

  useEffect(() => {
    if (!map || !followTruck || !activePos) return;
    const now = Date.now();
    if (now - lastPanAtRef.current < 450) return;
    lastPanAtRef.current = now;
    map.panTo({ lat: activePos.lat, lng: activePos.lng });
  }, [map, followTruck, activePos?.lat, activePos?.lng]);

  return null;
}

function TruckMarkerWithInfo({
  trip,
  pos,
  isActive,
  infoOpen,
  onSelect,
  onCloseInfo,
}: {
  trip: TrackedTrip;
  pos: LiveTruckPosition;
  isActive: boolean;
  infoOpen: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: pos.lat, lng: pos.lng }}
        zIndex={isActive ? 30 : 15}
        title={`${trip.plateNumber} · ${trip.label}`}
        onClick={onSelect}
      >
        <TruckPointGlyph headingDeg={pos.headingDeg} isActive={isActive} isApproved={trip.approvalStatus === 'Approved'} />
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onCloseInfo}>
          <div className="p-1 text-slate-900 space-y-1">
            <div className="font-mono text-xs font-bold text-emerald-800">{trip.plateNumber}</div>
            <div className="text-xs font-semibold text-slate-950">{trip.label}</div>
            <div className="text-[11px] text-slate-700">{pos.currentSegment}</div>
            <div className="text-[11px] font-mono text-slate-800">
              {pos.speedKmh} km/h · {pos.progressPct}% · {pos.etaText}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export const LiveTruckMap: React.FC<LiveTruckMapProps> = ({
  stops,
  segments,
  trips,
  activeTripId,
  onSelectTrip,
  elapsedSec,
  speedMultiplier,
  onToggleSpeed,
  isPlaying,
  onTogglePlay,
  pingIntervalMinutes = 3,
  lastPingAt,
  nextPingAt,
  etaMinutes,
  heightClass = 'h-[420px]',
}) => {
  const [followTruck, setFollowTruck] = useState(false);
  const [is3D, setIs3D] = useState(false);
  const [openInfoTripId, setOpenInfoTripId] = useState<string | null>(null);
  const [roadPathsByKey, setRoadPathsByKey] = useState<Record<string, LatLng[]>>({});
  const handleUserDrag = useCallback(() => setFollowTruck(false), []);
  const countdown = usePingCountdown(nextPingAt, pingIntervalMinutes);

  const stopLookup = useMemo(() => {
    const dict: Record<string, RouteStop> = {};
    stops.forEach((s) => {
      dict[s.id] = s;
    });
    return dict;
  }, [stops]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      trips.map(async (trip) => {
        const road = await fetchOsrmRoadPath(trip.routeStops, stopLookup);
        return road ? ([trip.routeStops.join('->'), road] as const) : null;
      })
    ).then((res) => {
      if (cancelled) return;
      const next: Record<string, LatLng[]> = {};
      let hasAny = false;
      res.forEach((item) => {
        if (item) {
          next[item[0]] = item[1];
          hasAny = true;
        }
      });
      if (hasAny) setRoadPathsByKey((prev) => ({ ...prev, ...next }));
    });
    return () => {
      cancelled = true;
    };
  }, [trips, stopLookup]);

  const livePositions = useMemo(() => {
    const list: LiveTruckPosition[] = [];
    trips.forEach((trip) => {
      const road = roadPathsByKey[trip.routeStops.join('->')];
      const pos = computeLiveTruckPosition(trip, segments, stopLookup, elapsedSec, speedMultiplier, road);
      if (pos) list.push(pos);
    });
    return list;
  }, [trips, segments, stopLookup, elapsedSec, speedMultiplier, roadPathsByKey]);

  const activeTrip = trips.find((t) => t.id === activeTripId) || trips[0];
  const activePos =
    livePositions.find((p) => p.tripId === (activeTrip?.id || activeTripId)) || livePositions[0];

  const activeStopIds = useMemo(() => {
    const set: Record<string, boolean> = {};
    (activeTrip?.routeStops || []).forEach((id) => {
      set[id] = true;
    });
    return set;
  }, [activeTrip]);

  const etaDisplay = etaMinutes
    ? `ETA ${Math.floor(etaMinutes / 60)}h ${etaMinutes % 60}m`
    : activePos?.etaText || 'Active Transit';

  return (
    <div className="glass-panel rounded-[4px] overflow-hidden">
      {/* Forest Pine Interval-Ping & Animation Controls Header */}
      <div className="bg-[#22332A] border-b border-[#EEF0E3]/20 px-4 py-2.5 text-[#EEF0E3] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation className="w-4 h-4 text-[#D3DB9E] shrink-0" />
          <span className="text-xs font-semibold truncate text-[#EEF0E3]">
            {activeTrip ? activeTrip.label : 'Dobato Interval Tracker'}
          </span>
          {activeTrip && (
            <span className="hidden sm:inline font-mono text-[11px] text-[#D3DB9E] shrink-0">
              · {activeTrip.plateNumber}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="px-2.5 py-1 rounded-[2px] bg-[#3E5530]/60 border border-[#D3DB9E]/35 font-mono text-[11px] font-semibold text-[#D3DB9E] inline-flex items-center gap-1">
            <Radio className="w-3 h-3 animate-pulse" />
            <span>{pingIntervalMinutes}m Ping · {countdown}</span>
          </span>

          <button
            type="button"
            onClick={onTogglePlay}
            className="px-2.5 py-1 rounded-[2px] bg-[#EEF0E3]/12 hover:bg-[#EEF0E3]/22 border border-[#EEF0E3]/25 text-xs font-semibold text-[#EEF0E3] inline-flex items-center gap-1 transition-colors"
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlaying ? 'Pause' : 'Animate'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSpeed}
            className="px-2.5 py-1 rounded-[2px] bg-[#EEF0E3]/12 hover:bg-[#EEF0E3]/22 border border-[#EEF0E3]/25 text-xs font-mono font-semibold text-[#EEF0E3] transition-colors"
          >
            {speedMultiplier}x
          </button>

          {HAS_MAPS_KEY && (
            <>
              <button
                type="button"
                onClick={() => setIs3D((prev) => !prev)}
                className={`px-2.5 py-1 rounded-[2px] text-xs font-semibold border transition-colors ${
                  is3D
                    ? 'bg-[#D3DB9E] text-[#1B2A1F] border-[#D3DB9E]'
                    : 'bg-[#EEF0E3]/12 hover:bg-[#EEF0E3]/22 text-[#EEF0E3] border-[#EEF0E3]/25'
                }`}
              >
                {is3D ? '2D' : '3D'}
              </button>
              <button
                type="button"
                onClick={() => setFollowTruck((prev) => !prev)}
                className={`px-2.5 py-1 rounded-[2px] text-xs font-semibold border inline-flex items-center gap-1 transition-colors ${
                  followTruck
                    ? 'bg-[#D3DB9E] text-[#1B2A1F] border-[#D3DB9E]'
                    : 'bg-[#EEF0E3]/12 hover:bg-[#EEF0E3]/22 text-[#EEF0E3] border-[#EEF0E3]/25'
                }`}
              >
                <Compass className="w-3 h-3" />
                <span>{followTruck ? 'Following' : 'Follow'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Smooth Animated Map Canvas (Google Maps or Leaflet Smooth Truck Animator) */}
      {!HAS_MAPS_KEY ? (
        <NepalRouteMap
          animatedTrips={trips}
          activeTripId={activeTrip?.id || activeTripId}
          elapsedSec={elapsedSec}
          speedMultiplier={speedMultiplier}
          heightClass={heightClass}
          footerLabel={`Every ${pingIntervalMinutes} min ping · Next refresh ${countdown}`}
        />
      ) : (
        <div className={`relative w-full ${heightClass}`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={{ lat: 27.9, lng: 84.65 }}
            defaultZoom={8}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            style={{ width: '100%', height: '100%' }}
          >
            <RoutePolylines
              trips={trips}
              segments={segments}
              stopLookup={stopLookup}
              roadPathsByKey={roadPathsByKey}
              activeTripId={activeTrip?.id || activeTripId}
            />

            <CameraController
              activePos={activePos}
              activeTripId={activeTrip?.id || activeTripId}
              followTruck={followTruck}
              is3D={is3D}
              onUserDrag={handleUserDrag}
            />

            {stops.map((stop) => {
              const onActiveRoute = Boolean(activeStopIds[stop.id]);
              return (
                <AdvancedMarker
                  key={stop.id}
                  position={{ lat: stop.lat, lng: stop.lng }}
                  zIndex={onActiveRoute ? 12 : 3}
                  title={stop.subtitle ? `${stop.name} — ${stop.subtitle}` : stop.name}
                >
                  <div className="flex flex-col items-center pointer-events-none select-none">
                    <div
                      className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold shadow-sm border whitespace-nowrap ${
                        onActiveRoute
                          ? 'bg-[#111A14]/95 text-[#D3DB9E] border-[#A7BB8B]/60'
                          : 'bg-[#22332A]/90 text-[#C8D3B3] border-[#EEF0E3]/20'
                      }`}
                    >
                      {stop.name}
                    </div>
                    <div
                      className={`w-2.5 h-2.5 rounded-full border-2 border-[#111A14] shadow mt-0.5 ${
                        onActiveRoute ? 'bg-[#D3DB9E]' : 'bg-[#6A7F4B]'
                      }`}
                    />
                  </div>
                </AdvancedMarker>
              );
            })}

            {livePositions.map((pos) => {
              const trip = trips.find((t) => t.id === pos.tripId);
              if (!trip) return null;
              const isActive = trip.id === (activeTrip?.id || activeTripId);
              return (
                <TruckMarkerWithInfo
                  key={trip.id}
                  trip={trip}
                  pos={pos}
                  isActive={isActive}
                  infoOpen={openInfoTripId === trip.id}
                  onSelect={() => {
                    onSelectTrip(trip.id);
                    setOpenInfoTripId(trip.id);
                  }}
                  onCloseInfo={() => setOpenInfoTripId(null)}
                />
              );
            })}
          </GoogleMap>
        </div>
      )}

      {/* Telemetry & Live ETA Footer */}
      <div className="glass-panel-subtle border-x-0 border-b-0 rounded-none p-4 space-y-3">
        {trips.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            {trips.map((tr) => {
              const selected = tr.id === (activeTrip?.id || activeTripId);
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => {
                    onSelectTrip(tr.id);
                    setOpenInfoTripId(null);
                  }}
                  className={`px-3 py-1.5 rounded-[2px] text-xs sm:text-sm font-semibold border transition-colors ${
                    selected
                      ? 'bg-[#22332A] dark:bg-[#D3DB9E] text-[#EEF0E3] dark:text-[#1B2A1F] border-[#22332A] dark:border-[#D3DB9E]'
                      : 'bg-[#1B2A1F]/5 dark:bg-[#EEF0E3]/5 text-[#47584A] dark:text-[#C8D3B3] border-[#1B2A1F]/18 dark:border-[#EEF0E3]/18 hover:bg-[#3E5530]/15'
                  }`}
                >
                  <span className="font-mono font-bold mr-1.5">{tr.plateNumber}</span>
                  <span>{tr.label.split('·').pop()?.trim()}</span>
                </button>
              );
            })}
          </div>
        )}

        {activeTrip && activePos && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">
                  {activePos.currentSegment}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[#47584A] dark:text-[#C8D3B3] font-medium">
                  <Gauge className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E]" />
                  {activePos.speedKmh} km/h
                </span>
                {lastPingAt && (
                  <span className="text-[#47584A] dark:text-[#C8D3B3] font-mono">
                    Last ping {new Date(lastPingAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 font-mono text-[#3E5530] dark:text-[#D3DB9E] font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  {etaDisplay}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFollowTruck(false);
                    setIs3D(false);
                    setOpenInfoTripId(null);
                  }}
                  title="Reset view"
                  className="text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3] inline-flex items-center gap-1 font-sans text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-2.5 bg-[#1B2A1F]/12 dark:bg-[#EEF0E3]/15 rounded-[2px] overflow-hidden">
                <div
                  className="h-full bg-[#3E5530] dark:bg-[#A7BB8B] transition-all duration-150"
                  style={{ width: `${activePos.progressPct}%` }}
                />
              </div>
              <span className="font-mono text-sm font-bold text-[#3E5530] dark:text-[#D3DB9E] tabular-nums w-12 text-right">
                {activePos.progressPct}%
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
