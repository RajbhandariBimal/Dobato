export interface NepalCity {
  name: string;
  nameNe: string;
  district: string;
  province: string;
  lat: number;
  lng: number;
  hubType: 'major' | 'corridor' | 'regional';
}

export const NEPAL_CITIES: NepalCity[] = [
  { name: 'Kathmandu', nameNe: 'काठमाडौं', district: 'Kathmandu', province: 'Bagmati', lat: 27.7172, lng: 85.324, hubType: 'major' },
  { name: 'Pokhara', nameNe: 'पोखरा', district: 'Kaski', province: 'Gandaki', lat: 28.2096, lng: 83.9856, hubType: 'major' },
  { name: 'Chitwan', nameNe: 'चितवन (भरतपुर)', district: 'Chitwan', province: 'Bagmati', lat: 27.6833, lng: 84.4333, hubType: 'major' },
  { name: 'Butwal', nameNe: 'बुटवल', district: 'Rupandehi', province: 'Lumbini', lat: 27.7006, lng: 83.4484, hubType: 'major' },
  { name: 'Biratnagar', nameNe: 'विराटनगर', district: 'Morang', province: 'Koshi', lat: 26.4525, lng: 87.2718, hubType: 'major' },
  { name: 'Nepalgunj', nameNe: 'नेपालगञ्ज', district: 'Banke', province: 'Lumbini', lat: 28.05, lng: 81.6167, hubType: 'major' },
  { name: 'Hetauda', nameNe: 'हेटौंडा', district: 'Makwanpur', province: 'Bagmati', lat: 27.4284, lng: 85.0322, hubType: 'major' },
  { name: 'Birgunj', nameNe: 'वीरगञ्ज', district: 'Parsa', province: 'Madhesh', lat: 27.0104, lng: 84.8774, hubType: 'regional' },
  { name: 'Bhairahawa', nameNe: 'भैरहवा', district: 'Rupandehi', province: 'Lumbini', lat: 27.5065, lng: 83.4508, hubType: 'regional' },
  { name: 'Dharan', nameNe: 'धरान', district: 'Sunsari', province: 'Koshi', lat: 26.8125, lng: 87.2835, hubType: 'regional' },
  { name: 'Itahari', nameNe: 'इटहरी', district: 'Sunsari', province: 'Koshi', lat: 26.6646, lng: 87.2718, hubType: 'corridor' },
  { name: 'Janakpur', nameNe: 'जनकपुर', district: 'Dhanusha', province: 'Madhesh', lat: 26.7271, lng: 85.9267, hubType: 'regional' },
  { name: 'Dhangadhi', nameNe: 'धनगढी', district: 'Kailali', province: 'Sudurpashchim', lat: 28.6852, lng: 80.5934, hubType: 'regional' },
  { name: 'Dang (Ghorahi)', nameNe: 'दाङ (घोराही)', district: 'Dang', province: 'Lumbini', lat: 28.0445, lng: 82.4871, hubType: 'regional' },
  { name: 'Mugling', nameNe: 'मुग्लिङ', district: 'Chitwan', province: 'Bagmati', lat: 27.8548, lng: 84.5608, hubType: 'corridor' },
  { name: 'Jomsom (Mustang)', nameNe: 'जोमसोम (मुस्ताङ)', district: 'Mustang', province: 'Gandaki', lat: 28.7806, lng: 83.7228, hubType: 'regional' },
];

export const FEATURED_CORRIDORS = [
  { from: 'Kathmandu', to: 'Pokhara', distanceKm: 205, estHours: 7, highway: 'Prithvi Highway' },
  { from: 'Kathmandu', to: 'Chitwan', distanceKm: 162, estHours: 5.5, highway: 'Prithvi & Mugling-Narayangadh' },
  { from: 'Kathmandu', to: 'Butwal', distanceKm: 275, estHours: 9, highway: 'Mahendra & Prithvi Highway' },
  { from: 'Kathmandu', to: 'Biratnagar', distanceKm: 398, estHours: 12, highway: 'BP & East-West Highway' },
  { from: 'Kathmandu', to: 'Nepalgunj', distanceKm: 525, estHours: 15, highway: 'Mahendra Highway' },
  { from: 'Kathmandu', to: 'Hetauda', distanceKm: 132, estHours: 4.5, highway: 'Tribhuvan / Kanti Lokpath' },
  { from: 'Pokhara', to: 'Butwal', distanceKm: 158, estHours: 5.5, highway: 'Siddhartha Highway' },
];

export const CORRIDOR_WAYPOINTS: Record<string, string[]> = {
  'Kathmandu-Pokhara': ['Kathmandu', 'Mugling', 'Pokhara'],
  'Pokhara-Kathmandu': ['Pokhara', 'Mugling', 'Kathmandu'],
  'Kathmandu-Chitwan': ['Kathmandu', 'Mugling', 'Chitwan'],
  'Chitwan-Kathmandu': ['Chitwan', 'Mugling', 'Kathmandu'],
  'Kathmandu-Butwal': ['Kathmandu', 'Mugling', 'Chitwan', 'Butwal'],
  'Butwal-Kathmandu': ['Butwal', 'Chitwan', 'Mugling', 'Kathmandu'],
  'Kathmandu-Hetauda': ['Kathmandu', 'Hetauda'],
  'Hetauda-Kathmandu': ['Hetauda', 'Kathmandu'],
  'Kathmandu-Biratnagar': ['Kathmandu', 'Hetauda', 'Janakpur', 'Itahari', 'Biratnagar'],
  'Biratnagar-Kathmandu': ['Biratnagar', 'Itahari', 'Janakpur', 'Hetauda', 'Kathmandu'],
  'Kathmandu-Nepalgunj': ['Kathmandu', 'Chitwan', 'Butwal', 'Dang (Ghorahi)', 'Nepalgunj'],
  'Nepalgunj-Kathmandu': ['Nepalgunj', 'Dang (Ghorahi)', 'Butwal', 'Chitwan', 'Kathmandu'],
  'Pokhara-Butwal': ['Pokhara', 'Butwal'],
  'Butwal-Pokhara': ['Butwal', 'Pokhara'],
};

export const VEHICLE_TYPES = [
  { value: 'pickup', label: 'Pickup Truck', labelNe: 'पिकअप ट्रक', typicalCapacityKg: 1200 },
  { value: 'mini_truck', label: 'Mini Truck (Tata 407 / Canter)', labelNe: 'मिनी ट्रक', typicalCapacityKg: 2500 },
  { value: 'medium_truck', label: 'Medium Cargo Truck', labelNe: 'मध्यम कार्गो ट्रक', typicalCapacityKg: 6000 },
  { value: 'heavy_truck', label: 'Heavy Truck (10-Wheeler)', labelNe: 'हेभी ट्रक', typicalCapacityKg: 14000 },
  { value: 'refrigerated', label: 'Refrigerated Cold-Chain Vehicle', labelNe: 'रेफ्रिजेरेटेड गाडी', typicalCapacityKg: 4000 },
  { value: 'container', label: 'Closed Container Truck', labelNe: 'कन्टेनर ट्रक', typicalCapacityKg: 8000 },
  { value: 'agricultural', label: 'Agricultural Transport Vehicle', labelNe: 'कृषि ढुवानी गाडी', typicalCapacityKg: 3500 },
] as const;

export const CARGO_CATEGORIES = [
  { value: 'agricultural_produce', label: 'Agricultural Produce', labelNe: 'कृषि उपज' },
  { value: 'fruits_vegetables', label: 'Fruits & Vegetables', labelNe: 'फलफूल तथा तरकारी' },
  { value: 'construction_materials', label: 'Construction Materials', labelNe: 'निर्माण सामग्री' },
  { value: 'furniture', label: 'Furniture', labelNe: 'फर्निचर' },
  { value: 'electronics', label: 'Electronics', labelNe: 'इलेक्ट्रोनिक्स' },
  { value: 'retail_inventory', label: 'Retail Inventory', labelNe: 'खुद्रा व्यापार सामग्री' },
  { value: 'industrial_goods', label: 'Industrial Goods', labelNe: 'औद्योगिक सामान' },
  { value: 'household_goods', label: 'Household Goods', labelNe: 'घरायसी सामान' },
  { value: 'other', label: 'Other', labelNe: 'अन्य' },
] as const;

export const BOOKING_STATUS_LABELS: Record<string, { en: string; ne: string }> = {
  pending: { en: 'Pending', ne: 'विचाराधीन' },
  negotiating: { en: 'Negotiating', ne: 'मोलमोलाई जारी' },
  confirmed: { en: 'Confirmed', ne: 'पुष्टि भयो' },
  pickup_scheduled: { en: 'Pickup Scheduled', ne: 'पिकअप तय भयो' },
  picked_up: { en: 'Picked Up', ne: 'सामान उठाइयो' },
  in_transit: { en: 'In Transit', ne: 'ढुवानीमा छ' },
  delivered: { en: 'Delivered', ne: 'पुर्‍याइयो' },
  completed: { en: 'Completed', ne: 'सम्पन्न भयो' },
  cancelled: { en: 'Cancelled', ne: 'रद्द भयो' },
  disputed: { en: 'Disputed', ne: 'विवादित' },
};

export function findCity(cityName: string): NepalCity | undefined {
  const normalized = cityName.trim().toLowerCase();
  return NEPAL_CITIES.find(
    (c) =>
      c.name.toLowerCase() === normalized ||
      c.name.toLowerCase().includes(normalized) ||
      normalized.includes(c.name.toLowerCase().split(' ')[0])
  );
}

export function getRouteDistanceKm(cityA: string, cityB: string): number {
  const direct = FEATURED_CORRIDORS.find(
    (c) =>
      (c.from.toLowerCase() === cityA.toLowerCase() && c.to.toLowerCase() === cityB.toLowerCase()) ||
      (c.to.toLowerCase() === cityA.toLowerCase() && c.from.toLowerCase() === cityB.toLowerCase())
  );
  if (direct) return direct.distanceKm;

  const a = findCity(cityA);
  const b = findCity(cityB);
  if (!a || !b) return 220;
  if (a.name === b.name) return 15;

  // Haversine * 1.48 mountain highway winding factor for Nepal
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const straightKm = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.max(25, Math.round(straightKm * 1.48));
}

export function isValidNepaliPhone(phone: string): boolean {
  if (!phone) return false;
  const cleaned = phone.replace(/[\s-]/g, '');
  return /^(?:\+?977)?(?:9[78]\d{8}|0\d{7,8})$/.test(cleaned);
}

export function formatNpr(amount: number): string {
  return `NPR ${Math.round(amount).toLocaleString('en-IN')}`;
}

// Accurate Bikram Sambat (BS) month lengths for BS 2078–2086 (approx 2021–2030 AD)
const BS_MONTH_DAYS: Record<number, number[]> = {
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 32, 31, 32, 30, 31, 30, 30, 29, 29, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
};

const BS_MONTH_NAMES_EN = [
  'Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin',
  'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
];

const BS_MONTH_NAMES_NE = [
  'वैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज',
  'कात्तिक', 'मङ्सिर', 'पुस', 'माघ', 'फागुन', 'चैत',
];

// Reference anchor: 2021-04-14 AD === 2078-01-01 BS
const ANCHOR_AD_UTC = Date.UTC(2021, 3, 14);

export function toBikramSambat(isoDate: string, lang: 'en' | 'ne' = 'en'): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  let diffDays = Math.floor((targetUtc - ANCHOR_AD_UTC) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return `${y + 57} BS`;
  }

  let bsYear = 2078;
  let bsMonth = 0;
  let bsDay = 1;

  while (diffDays > 0 && bsYear <= 2086) {
    const months = BS_MONTH_DAYS[bsYear];
    if (!months) break;
    const daysInCurrentMonth = months[bsMonth];
    if (diffDays < daysInCurrentMonth) {
      bsDay += diffDays;
      diffDays = 0;
    } else {
      diffDays -= daysInCurrentMonth;
      bsMonth += 1;
      if (bsMonth >= 12) {
        bsMonth = 0;
        bsYear += 1;
      }
    }
  }

  if (bsYear > 2086) {
    return `${y + 57} BS`;
  }

  return lang === 'ne'
    ? `${bsYear} ${BS_MONTH_NAMES_NE[bsMonth]} ${bsDay}`
    : `${BS_MONTH_NAMES_EN[bsMonth]} ${bsDay}, ${bsYear} BS`;
}

export function formatDualDate(isoDate: string, lang: 'en' | 'ne' = 'en'): { ad: string; bs: string } {
  if (!isoDate) return { ad: 'TBD', bs: '' };
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return { ad: isoDate, bs: '' };
  const ad = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return { ad, bs: toBikramSambat(isoDate, lang) };
}

export const RIPENESS_OPTIONS = [
  { value: 'just_harvested', label: 'Just Harvested · Peak Freshness (5–7 days)' },
  { value: 'optimal_2_4_days', label: 'Optimal Market Ripeness (2–4 days)' },
  { value: 'immediate_1_2_days', label: 'Ready Now · Immediate Sale (1–2 days)' },
  { value: 'shelf_stable', label: 'Cured / Shelf-Stable Produce' },
] as const;

export const ANTI_RIPENER_OPTIONS = [
  { value: 'chemical_free', label: '100% Chemical & Anti-Ripener Free' },
  { value: 'organic_certified', label: 'Organic Certified · Zero Carbide' },
  { value: 'low_residue', label: 'Low-Input Natural Harvest' },
  { value: 'standard_disclosed', label: 'Standard Farm Care (Disclosed)' },
] as const;

export const HYGIENE_CHECKLIST_ITEMS = [
  { key: 'sanitizedDeck', label: 'Cargo bed swept, washed & sanitized' },
  { key: 'ventilatedOrColdChain', label: 'Ventilation / cold-storage temperature verified' },
  { key: 'chemicalSeparation', label: 'Zero fuel, fertilizer, or chemical odor contamination' },
  { key: 'cleanCratesConfirmed', label: 'Food-grade clean crates & tarpaulin secured' },
] as const;

export const TRUST_SUPPORT_CONTACT = {
  email: 'HAMRO_EMAIL@EXAMPLE.COM',
  customerCarePhone: '+977-1-5970440',
  driverEmergencyHotline: '+977-9801100112',
  nepalHighwayPolice: '100',
  ambulance: '102',
};

export const TRANSLATIONS = {
  en: {
    brand: 'Dobato',
    tagline: 'Fresh Produce · Return Trucks',
    heroHeadline: 'Nepal Produce & Return Freight.',
    heroSubtitle: 'Direct farm-to-market transport with live road tracking.',
    findTransport: 'Browse Marketplace',
    listVehicle: 'Driver Hub',
    howItWorks: 'Network',
    marketplace: 'Marketplace',
    matching: 'Smart Matches',
    calculator: 'Fare Estimator',
    dashboard: 'Workspace',
    signIn: 'Sign In',
    nextReturnJourney: 'Active Return Routes',
    estimateDisclaimer: '',
    gpsDisclaimer: '',
  },
  ne: {
    brand: 'दोबाटो (Dobato)',
    tagline: 'ताजा उपज र फिर्ती ट्रक',
    heroHeadline: 'ताजा कृषि उपज र फिर्ती ढुवानी।',
    heroSubtitle: 'लाइभ सडक ट्र्याकिङ सहित किसान र बजार जोड्ने सञ्जाल।',
    findTransport: 'बजार हेर्नुहोस्',
    listVehicle: 'चालक हब',
    howItWorks: 'सञ्जाल',
    marketplace: 'बजार',
    matching: 'स्मार्ट म्याच',
    calculator: 'भाडा अनुमान',
    dashboard: 'ड्यासबोर्ड',
    signIn: 'साइन इन',
    nextReturnJourney: 'आगामी फिर्ती यात्रा',
    estimateDisclaimer: '',
    gpsDisclaimer: '',
  },
} as const;

