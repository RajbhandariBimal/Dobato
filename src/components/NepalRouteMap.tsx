import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { findCity, NEPAL_CITIES } from '../shared/nepalData';
import {
  buildRouteCoordinates,
  computeLiveTruckPosition,
  fetchOsrmRoadPath,
  LatLng,
  NEPAL_MAP_SEGMENTS,
  NEPAL_MAP_STOPS,
  resolveRouteStopIds,
  RouteStop,
  TrackedTrip,
} from '../shared/routeTracking';

export interface MapRouteLine {
  id: number | string;
  originCity: string;
  destinationCity: string;
  returnOriginCity?: string;
  returnDestinationCity?: string;
  label: string;
  isReturnLeg?: boolean;
}

export interface MapMarkerPoint {
  city: string;
  lat?: number;
  lng?: number;
  title: string;
  subtitle: string;
  kind: 'origin' | 'destination' | 'pickup' | 'delivery' | 'manual_checkin' | 'gps_verified' | 'interval_ping';
}

interface NepalRouteMapProps {
  routes?: MapRouteLine[];
  markers?: MapMarkerPoint[];
  animatedTrips?: TrackedTrip[];
  activeTripId?: string;
  elapsedSec?: number;
  speedMultiplier?: number;
  heightClass?: string;
  focusCity?: string;
  footerLabel?: string;
}

function buildTruckDivIcon(headingDeg: number, plateLabel: string, active: boolean): L.DivIcon {
  const color = active ? '#10b981' : '#38bdf8';
  return L.divIcon({
    className: 'dobato-leaflet-truck',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    html: `
      <div style="transform: rotate(${headingDeg}deg); transition: transform 120ms linear; width:38px; height:38px; display:flex; align-items:center; justify-content:center;">
        <svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" title="${plateLabel}">
          <circle cx="18" cy="18" r="15.5" fill="${color}" stroke="#070d0b" stroke-width="2.5"/>
          <rect x="13" y="13" width="10" height="14" rx="2" fill="#070d0b"/>
          <path d="M13.5 10.5C13.5 8.8 14.8 7.5 16.5 7.5H19.5C21.2 7.5 22.5 8.8 22.5 10.5V13.5H13.5V10.5Z" fill="#f59e0b"/>
          <path d="M18 4.8L20.6 7.5H15.4L18 4.8Z" fill="#ffffff"/>
        </svg>
      </div>
    `,
  });
}

export const NepalRouteMap: React.FC<NepalRouteMapProps> = ({
  routes = [],
  markers = [],
  animatedTrips = [],
  activeTripId,
  elapsedSec = 0,
  speedMultiplier = 1,
  heightClass = 'h-[360px]',
  focusCity,
  footerLabel = 'Live Highway Path · Smooth Truck Motion',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const staticLayerRef = useRef<L.LayerGroup | null>(null);
  const truckMarkersRef = useRef<Record<string, L.Marker>>({});
  const [roadPathsByKey, setRoadPathsByKey] = useState<Record<string, LatLng[]>>({});

  const stopLookup = useMemo(() => {
    const dict: Record<string, RouteStop> = {};
    NEPAL_MAP_STOPS.forEach((s) => {
      dict[s.id] = s;
    });
    return dict;
  }, []);

  // Fetch real OSRM road traces for all animated trips & route lines
  useEffect(() => {
    let cancelled = false;
    const stopKeysToFetch: string[][] = [];

    animatedTrips.forEach((t) => {
      if (t.routeStops.length >= 2) stopKeysToFetch.push(t.routeStops);
    });
    routes.forEach((r) => {
      const fromCity = r.returnOriginCity || r.originCity;
      const toCity = r.returnDestinationCity || r.destinationCity;
      stopKeysToFetch.push(resolveRouteStopIds(fromCity, toCity));
    });

    if (stopKeysToFetch.length === 0) return;

    Promise.all(
      stopKeysToFetch.map(async (stops) => {
        const key = stops.join('->');
        const road = await fetchOsrmRoadPath(stops, stopLookup);
        return road ? ([key, road] as const) : null;
      })
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, LatLng[]> = {};
      let added = false;
      for (const item of results) {
        if (item) {
          next[item[0]] = item[1];
          added = true;
        }
      }
      if (added) {
        setRoadPathsByKey((prev) => ({ ...prev, ...next }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [animatedTrips, routes, stopLookup]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [27.9, 84.55],
      zoom: 7,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    staticLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      staticLayerRef.current = null;
      truckMarkersRef.current = {};
    };
  }, []);

  // Draw road-traced corridors, hub stops & ping checkpoints
  useEffect(() => {
    const map = mapRef.current;
    const group = staticLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    if (markers.length === 0 && routes.length === 0 && animatedTrips.length === 0) {
      NEPAL_CITIES.filter((c) => c.hubType === 'major').forEach((city) => {
        L.circleMarker([city.lat, city.lng], {
          radius: 6,
          color: '#34d399',
          weight: 2,
          fillColor: '#059669',
          fillOpacity: 0.9,
        })
          .bindPopup(`<strong>${city.name}</strong><br/>${city.district}, ${city.province}`)
          .addTo(group);
        boundsPoints.push([city.lat, city.lng]);
      });
    }

    // Draw road-traced polylines for animated trips + start/end markers
    animatedTrips.forEach((trip) => {
      const key = trip.routeStops.join('->');
      const path =
        roadPathsByKey[key] || buildRouteCoordinates(trip.routeStops, NEPAL_MAP_SEGMENTS, stopLookup);
      if (path.length >= 2) {
        const isActive = !activeTripId || trip.id === activeTripId;
        if (isActive) {
          // Outer road casing for crisp highway visibility
          L.polyline(
            path.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
            {
              color: '#052e23',
              weight: 8,
              opacity: 0.55,
            }
          ).addTo(group);
        }

        L.polyline(
          path.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
          {
            color: isActive ? '#10b981' : '#64748b',
            weight: isActive ? 4.5 : 2.5,
            opacity: isActive ? 0.96 : 0.45,
          }
        )
          .bindPopup(`<strong>${trip.label}</strong>`)
          .addTo(group);

        if (isActive) {
          const startPt = path[0];
          const endPt = path[path.length - 1];
          L.circleMarker([startPt.lat, startPt.lng], {
            radius: 6,
            color: '#ffffff',
            weight: 2,
            fillColor: '#0ea5e9',
            fillOpacity: 1,
          })
            .bindPopup(`Pickup: ${stopLookup[trip.routeStops[0]]?.name || 'Origin'}`)
            .addTo(group);

          L.circleMarker([endPt.lat, endPt.lng], {
            radius: 7,
            color: '#ffffff',
            weight: 2,
            fillColor: '#10b981',
            fillOpacity: 1,
          })
            .bindPopup(`Destination: ${stopLookup[trip.routeStops[trip.routeStops.length - 1]]?.name || 'Destination'}`)
            .addTo(group);
        }

        path.forEach((pt) => boundsPoints.push([pt.lat, pt.lng]));
      }
    });

    // Trace road geometry for route lines (never straight lines)
    routes.forEach((r) => {
      const fromName = r.returnOriginCity || r.originCity;
      const toName = r.returnDestinationCity || r.destinationCity;
      const stopIds = resolveRouteStopIds(fromName, toName);
      const key = stopIds.join('->');
      const roadPath =
        roadPathsByKey[key] || buildRouteCoordinates(stopIds, NEPAL_MAP_SEGMENTS, stopLookup);
      const a = findCity(fromName);
      const b = findCity(toName);

      if (roadPath.length >= 2) {
        L.polyline(
          roadPath.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
          {
            color: '#052e23',
            weight: 7,
            opacity: 0.4,
          }
        ).addTo(group);

        L.polyline(
          roadPath.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
          {
            color: r.isReturnLeg === false ? '#64748b' : '#10b981',
            weight: 4,
            opacity: 0.94,
            dashArray: r.isReturnLeg === false ? '6 6' : undefined,
          }
        )
          .bindPopup(`<strong>${r.label}</strong>`)
          .addTo(group);

        roadPath.forEach((pt) => boundsPoints.push([pt.lat, pt.lng]));
      } else if (a && b) {
        boundsPoints.push([a.lat, a.lng], [b.lat, b.lng]);
      }

      if (a && b) {
        L.circleMarker([a.lat, a.lng], {
          radius: 5.5,
          color: '#f8fafc',
          weight: 2,
          fillColor: '#0ea5e9',
          fillOpacity: 1,
        })
          .bindPopup(`Pickup: ${a.name}`)
          .addTo(group);

        L.circleMarker([b.lat, b.lng], {
          radius: 6.5,
          color: '#34d399',
          weight: 2,
          fillColor: '#10b981',
          fillOpacity: 0.95,
        })
          .bindPopup(`Destination: ${b.name}`)
          .addTo(group);
      }
    });

    markers.forEach((m) => {
      const cityInfo = findCity(m.city);
      const lat = m.lat ?? cityInfo?.lat;
      const lng = m.lng ?? cityInfo?.lng;
      if (lat === undefined || lng === undefined) return;

      const colorMap: Record<MapMarkerPoint['kind'], string> = {
        origin: '#334155',
        destination: '#10b981',
        pickup: '#0ea5e9',
        delivery: '#10b981',
        manual_checkin: '#f59e0b',
        gps_verified: '#22c55e',
        interval_ping: '#10b981',
      };

      L.circleMarker([lat, lng], {
        radius: m.kind === 'interval_ping' || m.kind === 'manual_checkin' ? 8 : 6,
        color: '#ffffff',
        weight: 2.5,
        fillColor: colorMap[m.kind],
        fillOpacity: 0.95,
      })
        .bindPopup(`<div style="font-size:13px;"><strong>${m.title}</strong><br/><span>${m.subtitle}</span></div>`)
        .addTo(group);

      boundsPoints.push([lat, lng]);
    });

    if (focusCity) {
      const fc = findCity(focusCity);
      if (fc) {
        map.setView([fc.lat, fc.lng], 9);
        return;
      }
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 10 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 9);
    }
  }, [routes, markers, animatedTrips, activeTripId, focusCity, roadPathsByKey, stopLookup]);

  // Smooth truck animation along the traced road polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeIds = new Set(animatedTrips.map((t) => t.id));
    Object.keys(truckMarkersRef.current).forEach((id) => {
      if (!activeIds.has(id)) {
        truckMarkersRef.current[id].remove();
        delete truckMarkersRef.current[id];
      }
    });

    animatedTrips.forEach((trip) => {
      const key = trip.routeStops.join('->');
      const pos = computeLiveTruckPosition(
        trip,
        NEPAL_MAP_SEGMENTS,
        stopLookup,
        elapsedSec,
        speedMultiplier,
        roadPathsByKey[key]
      );
      if (!pos) return;
      const isActive = !activeTripId || trip.id === activeTripId;
      const existing = truckMarkersRef.current[trip.id];
      const icon = buildTruckDivIcon(pos.headingDeg, trip.plateNumber, isActive);

      if (existing) {
        existing.setLatLng([pos.lat, pos.lng]);
        existing.setIcon(icon);
      } else {
        const marker = L.marker([pos.lat, pos.lng], {
          icon,
          zIndexOffset: isActive ? 500 : 100,
        })
          .bindPopup(
            `<div style="font-size:13px;"><strong>${trip.plateNumber}</strong><br/>${trip.label}<br/><span>${pos.etaText}</span></div>`
          )
          .addTo(map);
        truckMarkersRef.current[trip.id] = marker;
      }
    });
  }, [animatedTrips, activeTripId, elapsedSec, speedMultiplier, roadPathsByKey, stopLookup]);

  return (
    <div className="relative glass-panel rounded-[4px] overflow-hidden dark-map-tiles">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="glass-panel-subtle border-x-0 border-b-0 rounded-none px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#47584A] dark:text-[#C8D3B3]">
        <div className="flex items-center gap-4 font-semibold">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-1 bg-[#10b981] rounded-full" />
            Traced Highway Road
          </span>
        </div>
        <span className="text-[#3E5530] dark:text-[#D3DB9E] font-mono text-xs sm:text-sm font-semibold">
          {footerLabel}
        </span>
      </div>
    </div>
  );
};
