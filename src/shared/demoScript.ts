export interface DemoChapter {
  id: string;
  index: number;
  title: string;
  kicker: string;
  durationHintSec: number;
  narration: string;
  captions: Array<{ atRatio: number; text: string }>;
  highlights: string[];
}

export const DEMO_CHAPTERS: DemoChapter[] = [
  {
    id: 'farmer-hardships',
    index: 1,
    title: 'Why Farmers Lose Harvests Before Market',
    kicker: '01. The Challenge',
    durationHintSec: 15,
    narration:
      'Across Nepal, farmers work all season to harvest apples, vegetables, and grain, yet struggle to sell them in city markets. Without reliable, official transport couriers for rural corridors, perishable crops often sit stranded and go to waste. Farmers face expensive full-truck rates, middlemen taking steep cuts, and zero visibility once produce leaves the farm.',
    captions: [
      {
        atRatio: 0,
        text: 'Farmers struggle to reach city markets — without reliable official couriers, fresh crops often spoil and go to waste.',
      },
      {
        atRatio: 0.52,
        text: 'Hiring full trucks is too costly, middlemen cut farm-gate prices, and informal carriers lack tracking or cold-chain care.',
      },
    ],
    highlights: ['Crops Spoiling Unsold', 'No Official Rural Couriers', 'High Full-Truck Costs'],
  },
  {
    id: 'intro',
    index: 2,
    title: 'Turning Empty Return Trips Into Revenue',
    kicker: '02. The Dobato Solution',
    durationHintSec: 13,
    narration:
      'Meanwhile, commercial trucks deliver outbound freight from Kathmandu to Pokhara, Chitwan, and Biratnagar — and drive back completely empty. Dobato bridges that gap by turning unused return truck space into verified, affordable transport so farmers save crops and every journey earns.',
    captions: [
      {
        atRatio: 0,
        text: 'Trucks that deliver outbound cargo across Nepal often drive back completely empty.',
      },
      {
        atRatio: 0.5,
        text: 'Dobato turns empty return space into reliable, shared freight for farmers and businesses.',
      },
    ],
    highlights: ['Pokhara ↔ Kathmandu · 205 km', 'Shared NPR/kg Pricing', 'Zero Empty Backhauls'],
  },
  {
    id: 'roles',
    index: 3,
    title: 'Three Workspaces & Bilingual Nepali Support',
    kicker: '03. Role Entry',
    durationHintSec: 12,
    narration:
      'Start by choosing your role: Customer for shippers and farmers, Transport Operator for fleet owners, or Admin for platform verification. You can switch between English and Nepali anytime, with automatic Bikram Sambat dual dates across every booking.',
    captions: [
      {
        atRatio: 0,
        text: 'Choose Customer, Transport Operator, or Admin from the Role Entry Gate.',
      },
      {
        atRatio: 0.5,
        text: 'Switch instantly between English and नेपाली with dual AD / Bikram Sambat dates.',
      },
    ],
    highlights: ['Customer · Operator · Admin', 'English / नेपाली Toggle', 'Dual AD & BS Dates'],
  },
  {
    id: 'corridors',
    index: 4,
    title: 'Live Highway Corridors & Price Estimator',
    kicker: '04. Corridors & Pricing',
    durationHintSec: 14,
    narration:
      'On the overview page, explore Nepal highway corridors with live animated truck tracking along Prithvi, Mahendra, and East-West highways. Enter your pickup city, destination, weight, and vehicle type in the Price Estimator to calculate transparent NPR rates and preview compatible return trucks.',
    captions: [
      {
        atRatio: 0,
        text: 'Inspect live animated freight movement across major Nepal highway corridors.',
      },
      {
        atRatio: 0.48,
        text: 'Estimate NPR rates by route distance, cargo weight, urgency, and refrigeration.',
      },
    ],
    highlights: ['Prithvi & Mahendra Highways', 'Live Truck Map Telemetry', 'Instant NPR Estimate'],
  },
  {
    id: 'marketplace',
    index: 5,
    title: 'Smart Marketplace & Shipment Tracking',
    kicker: '05. Marketplace',
    durationHintSec: 13,
    narration:
      'Open the Marketplace to filter verified return vehicles by origin, destination, kilogram capacity, or cold-chain refrigeration. Switch to Open Cargo to inspect loads waiting for transport, or enter any tracking ID to view its chronological highway timeline.',
    captions: [
      {
        atRatio: 0,
        text: 'Filter available return trucks by route, vehicle class, capacity, and cold-chain.',
      },
      {
        atRatio: 0.52,
        text: 'Track active shipments by ID with manual driver check-ins and GPS verification.',
      },
    ],
    highlights: ['Available Return Vehicles', 'Open Cargo Board', 'Live Tracking Lookup'],
  },
  {
    id: 'customer',
    index: 6,
    title: 'Customer Workflow: Post Cargo & Book Space',
    kicker: '06. Customer Workspace',
    durationHintSec: 14,
    narration:
      'Inside the Customer Workspace, post a cargo request with weight, volume, budget, and handling notes. Dobato scores compatible returning trucks by route alignment, capacity, and schedule. Send a booking request, negotiate NPR offers directly, and confirm delivery when your cargo arrives.',
    captions: [
      {
        atRatio: 0,
        text: 'Post cargo details and get instant percentage match scores against returning trucks.',
      },
      {
        atRatio: 0.52,
        text: 'Submit offers, negotiate NPR rates, and confirm safe delivery.',
      },
    ],
    highlights: ['Automated Match Scoring', 'In-App NPR Negotiation', 'Delivery Confirmation'],
  },
  {
    id: 'operator',
    index: 7,
    title: 'Operator Workflow: Fleet, Check-Ins & Live Chat',
    kicker: '07. Operator Workspace',
    durationHintSec: 14,
    narration:
      'Transport Operators register trucks with bluebooks and route permits, then publish outbound and return legs with per-kilogram or fixed rates. Accepting a booking updates remaining truck capacity atomically, generates a tracking code, and connects both sides via real-time chat and highway check-ins.',
    captions: [
      {
        atRatio: 0,
        text: 'Register fleet vehicles, upload documents, and publish return leg capacity.',
      },
      {
        atRatio: 0.5,
        text: 'Accept bookings atomically, message shippers live, and log highway check-ins.',
      },
    ],
    highlights: ['Atomic Capacity Locking', 'Real-Time WebSocket Chat', 'Driver Highway Check-Ins'],
  },
  {
    id: 'admin',
    index: 8,
    title: 'Admin Verification, Safety & Analytics',
    kicker: '08. Admin Console',
    durationHintSec: 13,
    narration:
      'Finally, the passcode-protected Admin Console lets moderators verify transport companies and vehicle documents, review flagged listings and disputes, flag delayed shipments, and monitor platform-wide capacity utilization and NPR volume.',
    captions: [
      {
        atRatio: 0,
        text: 'Verify companies and bluebooks, moderate cargo listings, and resolve disputes.',
      },
      {
        atRatio: 0.52,
        text: 'Monitor active hubs, capacity utilization, and confirmed NPR volume.',
      },
    ],
    highlights: ['Company & Bluebook Review', 'Dispute & Report Triage', 'Corridor Analytics'],
  },
];
