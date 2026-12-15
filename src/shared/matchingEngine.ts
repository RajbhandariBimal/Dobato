import { CORRIDOR_WAYPOINTS, getRouteDistanceKm } from './nepalData.ts';

export interface RouteCandidate {
  id: number;
  vehicleId: number;
  operatorId: number;
  originCity: string;
  destinationCity: string;
  returnOriginCity: string;
  returnDestinationCity: string;
  outboundDepartureDate: string;
  returnDepartureDate: string;
  estimatedArrivalDate: string;
  availableReturnCapacityKg: number;
  pricingModel: string;
  ratePerKgNpr: number;
  fixedPriceNpr: number;
  minPriceNpr: number;
  minBookingKg: number;
  isNegotiable: boolean;
  routeDistanceKm: number;
  status: string;
  vehicle: {
    id: number;
    registrationNumber: string;
    vehicleType: string;
    makeModel: string;
    maxCapacityKg: number;
    availableCapacityKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    volumeM3: number;
    photoUrl: string;
    approvalStatus: string;
    isRefrigerated: boolean;
    handlesFragile: boolean;
    handlesAgricultural: boolean;
    currentCity: string;
    ratingAvg: number;
  };
  company?: {
    companyName: string;
    verificationStatus: string;
    ratingAvg: number;
  };
}

export interface CargoCandidate {
  id: number;
  customerId: number;
  title: string;
  category: string;
  pickupCity: string;
  deliveryCity: string;
  weightKg: number;
  volumeM3: number;
  packageCount: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  pickupDate: string;
  deliveryDeadline: string;
  budgetNpr: number;
  isFragile: boolean;
  isPerishable: boolean;
  requiresRefrigeration: boolean;
  specialHandling?: string | null;
  status: string;
}

export interface MatchBreakdown {
  route: number; // max 30
  capacity: number; // max 25
  date: number; // max 20
  suitability: number; // max 15
  pricing: number; // max 10
}

export interface MatchResult {
  compatible: boolean;
  exclusionReason?: string;
  score: number;
  breakdown: MatchBreakdown;
  isReturnLegMatch: boolean;
  estimatedPriceNpr: number;
  explanation: string;
}

export function estimateTransportPrice(params: {
  originCity: string;
  destinationCity: string;
  weightKg: number;
  volumeM3?: number;
  vehicleType: string;
  availableCapacityKg?: number;
  urgent?: boolean;
  pricingModel?: string;
  ratePerKgNpr?: number;
  fixedPriceNpr?: number;
  minPriceNpr?: number;
}): {
  estimatedNpr: number;
  distanceKm: number;
  baseRatePerKg: number;
  isBackhaulDiscounted: boolean;
} {
  const distanceKm = getRouteDistanceKm(params.originCity, params.destinationCity);

  // If route specifies exact pricing model, honor it
  if (params.pricingModel === 'fixed' || params.pricingModel === 'per_vehicle') {
    const fixed = params.fixedPriceNpr || params.minPriceNpr || 15000;
    const urgencyMultiplier = params.urgent ? 1.12 : 1;
    return {
      estimatedNpr: Math.round(fixed * urgencyMultiplier),
      distanceKm,
      baseRatePerKg: Math.round((fixed / Math.max(1, params.weightKg)) * 10) / 10,
      isBackhaulDiscounted: true,
    };
  }

  if (params.pricingModel === 'per_kg' && params.ratePerKgNpr) {
    const raw = params.weightKg * params.ratePerKgNpr;
    const floor = params.minPriceNpr || 2500;
    const urgencyMultiplier = params.urgent ? 1.12 : 1;
    return {
      estimatedNpr: Math.round(Math.max(raw, floor) * urgencyMultiplier),
      distanceKm,
      baseRatePerKg: params.ratePerKgNpr,
      isBackhaulDiscounted: true,
    };
  }

  // General Nepal highway backhaul estimator (~25-35% cheaper than dedicated one-way hire)
  const vehicleFactorMap: Record<string, number> = {
    pickup: 0.042,
    mini_truck: 0.038,
    medium_truck: 0.034,
    heavy_truck: 0.03,
    refrigerated: 0.048,
    container: 0.039,
    agricultural: 0.035,
  };
  const perKgKm = vehicleFactorMap[params.vehicleType] ?? 0.036;
  const volWeightKg = params.volumeM3 ? params.volumeM3 * 180 : params.weightKg;
  const chargeableWeight = Math.max(params.weightKg, volWeightKg * 0.75);
  const urgencyMultiplier = params.urgent ? 1.15 : 1;
  const rawEstimate = chargeableWeight * distanceKm * perKgKm * urgencyMultiplier;
  const estimatedNpr = Math.max(1800, Math.round(rawEstimate / 50) * 50);

  return {
    estimatedNpr,
    distanceKm,
    baseRatePerKg: Math.round((estimatedNpr / Math.max(1, params.weightKg)) * 10) / 10,
    isBackhaulDiscounted: true,
  };
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${dateB.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 99;
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function isAlongCorridor(routeFrom: string, routeTo: string, pickup: string, delivery: string): boolean {
  const key = `${routeFrom}-${routeTo}`;
  const waypoints = CORRIDOR_WAYPOINTS[key];
  if (!waypoints) return false;
  const pIdx = waypoints.findIndex((w) => w.toLowerCase().includes(pickup.toLowerCase().split(' ')[0]));
  const dIdx = waypoints.findIndex((w) => w.toLowerCase().includes(delivery.toLowerCase().split(' ')[0]));
  return pIdx !== -1 && dIdx !== -1 && pIdx < dIdx;
}

export function evaluateMatch(route: RouteCandidate, cargo: CargoCandidate): MatchResult {
  const zeroBreakdown: MatchBreakdown = { route: 0, capacity: 0, date: 0, suitability: 0, pricing: 0 };

  // Hard Constraint 1: Vehicle must be approved (if checking marketplace) and route active
  if (route.status === 'completed' || route.status === 'cancelled') {
    return {
      compatible: false,
      exclusionReason: 'Route is no longer active.',
      score: 0,
      breakdown: zeroBreakdown,
      isReturnLegMatch: false,
      estimatedPriceNpr: 0,
      explanation: 'Route is closed or completed.',
    };
  }

  // Hard Constraint 2: Weight capacity & minimum booking weight
  if (cargo.weightKg > route.availableReturnCapacityKg) {
    return {
      compatible: false,
      exclusionReason: `Cargo weight (${cargo.weightKg} kg) exceeds available return capacity (${route.availableReturnCapacityKg} kg).`,
      score: 0,
      breakdown: zeroBreakdown,
      isReturnLegMatch: false,
      estimatedPriceNpr: 0,
      explanation: 'Cargo exceeds remaining capacity.',
    };
  }

  // Hard Constraint 3: Dimensions / Volume fit
  if (
    cargo.volumeM3 > route.vehicle.volumeM3 * 1.05 ||
    cargo.lengthCm > route.vehicle.lengthCm ||
    cargo.widthCm > route.vehicle.widthCm ||
    cargo.heightCm > route.vehicle.heightCm
  ) {
    return {
      compatible: false,
      exclusionReason: 'Cargo dimensions or volume exceed vehicle cargo bay.',
      score: 0,
      breakdown: zeroBreakdown,
      isReturnLegMatch: false,
      estimatedPriceNpr: 0,
      explanation: 'Cargo dimensions exceed vehicle bay limits.',
    };
  }

  // Hard Constraint 4: Refrigeration requirement
  if (cargo.requiresRefrigeration && !route.vehicle.isRefrigerated) {
    return {
      compatible: false,
      exclusionReason: 'Cargo requires refrigeration, but vehicle is not cold-chain equipped.',
      score: 0,
      breakdown: zeroBreakdown,
      isReturnLegMatch: false,
      estimatedPriceNpr: 0,
      explanation: 'Refrigerated vehicle required.',
    };
  }

  // 1. Route Compatibility (0 - 30)
  let routeScore = 0;
  let isReturnLegMatch = false;
  const p = cargo.pickupCity.trim().toLowerCase();
  const d = cargo.deliveryCity.trim().toLowerCase();
  const rOrig = route.returnOriginCity.trim().toLowerCase();
  const rDest = route.returnDestinationCity.trim().toLowerCase();
  const oOrig = route.originCity.trim().toLowerCase();
  const oDest = route.destinationCity.trim().toLowerCase();

  if (p === rOrig && d === rDest) {
    routeScore = 30;
    isReturnLegMatch = true;
  } else if (isAlongCorridor(route.returnOriginCity, route.returnDestinationCity, cargo.pickupCity, cargo.deliveryCity)) {
    routeScore = 24;
    isReturnLegMatch = true;
  } else if (p === oOrig && d === oDest) {
    routeScore = 25;
    isReturnLegMatch = false;
  } else if (isAlongCorridor(route.originCity, route.destinationCity, cargo.pickupCity, cargo.deliveryCity)) {
    routeScore = 19;
    isReturnLegMatch = false;
  } else {
    return {
      compatible: false,
      exclusionReason: `Route (${route.returnOriginCity} → ${route.returnDestinationCity}) does not cover ${cargo.pickupCity} → ${cargo.deliveryCity}.`,
      score: 0,
      breakdown: zeroBreakdown,
      isReturnLegMatch: false,
      estimatedPriceNpr: 0,
      explanation: 'Incompatible route.',
    };
  }

  // 2. Capacity Compatibility (0 - 25)
  const utilization = cargo.weightKg / Math.max(1, route.availableReturnCapacityKg);
  let capacityScore = 15;
  if (utilization >= 0.45 && utilization <= 0.95) {
    capacityScore = 25;
  } else if (utilization > 0.95) {
    capacityScore = 24;
  } else if (utilization >= 0.2) {
    capacityScore = 21;
  } else {
    capacityScore = 16;
  }
  if (cargo.weightKg < route.minBookingKg) {
    capacityScore = Math.max(8, capacityScore - 6);
  }

  // 3. Date Compatibility (0 - 20)
  const depDate = isReturnLegMatch ? route.returnDepartureDate : route.outboundDepartureDate;
  const daysFromPickup = daysBetween(cargo.pickupDate, depDate); // >= 0 means departs on or after pickupDate
  const daysBeforeDeadline = daysBetween(route.estimatedArrivalDate, cargo.deliveryDeadline); // >= 0 means arrives on or before deadline

  let dateScore = 0;
  if (daysFromPickup >= 0 && daysFromPickup <= 2 && daysBeforeDeadline >= 0) {
    dateScore = 20;
  } else if (daysFromPickup >= -1 && daysFromPickup <= 3 && daysBeforeDeadline >= -1) {
    dateScore = 16;
  } else if (daysFromPickup >= -2 && daysFromPickup <= 5 && daysBeforeDeadline >= -2) {
    dateScore = 11;
  } else {
    dateScore = 5;
  }

  // 4. Vehicle Suitability (0 - 15)
  let suitabilityScore = 10;
  const isAgriCargo = cargo.category === 'agricultural_produce' || cargo.category === 'fruits_vegetables';
  if (cargo.requiresRefrigeration && route.vehicle.isRefrigerated) {
    suitabilityScore = 15;
  } else if (isAgriCargo && (route.vehicle.handlesAgricultural || route.vehicle.isRefrigerated)) {
    suitabilityScore = cargo.isPerishable && route.vehicle.isRefrigerated ? 15 : 14;
  } else if (cargo.isFragile && !route.vehicle.handlesFragile) {
    suitabilityScore = 4;
  } else if (cargo.isFragile && route.vehicle.handlesFragile) {
    suitabilityScore = 14;
  } else if (route.vehicle.vehicleType === 'medium_truck' || route.vehicle.vehicleType === 'container') {
    suitabilityScore = 14;
  }

  // 5. Pricing Compatibility (0 - 10)
  const priceCalc = estimateTransportPrice({
    originCity: cargo.pickupCity,
    destinationCity: cargo.deliveryCity,
    weightKg: cargo.weightKg,
    volumeM3: cargo.volumeM3,
    vehicleType: route.vehicle.vehicleType,
    availableCapacityKg: route.availableReturnCapacityKg,
    pricingModel: route.pricingModel,
    ratePerKgNpr: route.ratePerKgNpr,
    fixedPriceNpr: route.fixedPriceNpr,
    minPriceNpr: route.minPriceNpr,
  });

  const estimatedPriceNpr = priceCalc.estimatedNpr;
  let pricingScore = 6;
  if (cargo.budgetNpr >= estimatedPriceNpr) {
    pricingScore = 10;
  } else if (cargo.budgetNpr >= estimatedPriceNpr * 0.85 && route.isNegotiable) {
    pricingScore = 8;
  } else if (cargo.budgetNpr >= estimatedPriceNpr * 0.7) {
    pricingScore = 5;
  } else {
    pricingScore = 2;
  }

  const totalScore = Math.min(
    100,
    Math.max(0, routeScore + capacityScore + dateScore + suitabilityScore + pricingScore)
  );

  const legLabel = isReturnLegMatch ? 'return journey' : 'scheduled trip';
  const explanation = `${totalScore}% Match — Your ${cargo.weightKg.toLocaleString()} kg cargo fits this vehicle's ${route.availableReturnCapacityKg.toLocaleString()} kg available capacity on its ${route.returnOriginCity} → ${route.returnDestinationCity} ${legLabel}, and the ${route.returnDepartureDate} schedule aligns with your timeline.`;

  return {
    compatible: true,
    score: totalScore,
    breakdown: {
      route: routeScore,
      capacity: capacityScore,
      date: dateScore,
      suitability: suitabilityScore,
      pricing: pricingScore,
    },
    isReturnLegMatch,
    estimatedPriceNpr,
    explanation,
  };
}
