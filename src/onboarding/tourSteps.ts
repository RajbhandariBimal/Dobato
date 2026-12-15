import { DobatoUserRole } from '../context/AuthContext';

export type TourAppView = 'landing' | 'marketplace' | 'seller' | 'operator' | 'customer' | 'chat';

export type TourSubTab =
  | 'cargo'
  | 'vehicles'
  | 'tracking'
  | 'overview'
  | 'post'
  | 'bookings'
  | 'profile'
  | 'offers'
  | 'return'
  | 'fleet'
  | 'schedule'
  | 'verify';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right' | 'auto';

export interface TourStep {
  id: string;
  role: DobatoUserRole;
  view: TourAppView;
  subTab?: TourSubTab;
  targetSelector: string;
  fallbackSelector?: string;
  title: string;
  description: string;
  placement?: TooltipPlacement;
  allowInteraction?: boolean;
  interactionHint?: string;
}

export const ROLE_DISPLAY_NAMES: Record<DobatoUserRole, string> = {
  customer: 'Customer',
  seller: 'Seller',
  operator: 'Freelance Rider',
};

export const TOUR_STEPS_BY_ROLE: Record<DobatoUserRole, TourStep[]> = {
  customer: [
    {
      id: 'customer-browse-produce',
      role: 'customer',
      view: 'marketplace',
      subTab: 'cargo',
      targetSelector: '[data-tour="marketplace-first-lot"]',
      fallbackSelector: '[data-tour="marketplace-cargo-grid"]',
      title: 'Browse Fruits & Vegetables',
      description:
        'Explore fresh produce directly from Nepali farms with transparent NPR/kg pricing, ripeness windows, cold-storage tags, and chemical-free disclosures.',
      placement: 'right',
    },
    {
      id: 'customer-explore-sellers',
      role: 'customer',
      view: 'marketplace',
      subTab: 'cargo',
      targetSelector: '[data-tour="seller-review-trigger"]',
      fallbackSelector: '[data-tour="marketplace-first-lot"]',
      title: 'Explore Sellers & Reviews',
      description:
        'Tap any seller name and rating to read verified buyer reviews and inspect quality history before placing an order.',
      placement: 'top',
      allowInteraction: true,
      interactionHint: 'You can click the seller rating now to inspect reviews.',
    },
    {
      id: 'customer-select-order',
      role: 'customer',
      view: 'marketplace',
      subTab: 'cargo',
      targetSelector: '[data-tour="order-book-btn"]',
      fallbackSelector: '[data-tour="marketplace-first-lot"]',
      title: 'Select Produce & Place Orders',
      description:
        'Click Order & Book to choose your quantity in kilograms, pair with a verified returning truck, and confirm your offer.',
      placement: 'top',
      allowInteraction: true,
      interactionHint: 'Click Order & Book anytime to test placing an order.',
    },
    {
      id: 'customer-delivery-info',
      role: 'customer',
      view: 'customer',
      subTab: 'post',
      targetSelector: '[data-tour="customer-delivery-fields"]',
      title: 'Enter Delivery Information',
      description:
        'Posting a custom order? Choose your pickup origin, delivery city, weight, and freight budget to automatically match returning trucks.',
      placement: 'bottom',
      allowInteraction: true,
    },
    {
      id: 'customer-manage-requests',
      role: 'customer',
      view: 'customer',
      subTab: 'overview',
      targetSelector: '[data-tour="customer-overview-matches"]',
      title: 'Compare Trucks & Confirm',
      description:
        'Review your active produce requests alongside scored return-trip trucks, message or call drivers, and submit a booking request.',
      placement: 'bottom',
    },
    {
      id: 'customer-track-delivery',
      role: 'customer',
      view: 'customer',
      subTab: 'bookings',
      targetSelector: '[data-tour="customer-tracking-otp"]',
      title: 'Track Your Truck Live',
      description:
        'Follow live road-traced truck movement and share your 4-digit Delivery Code only when your produce arrives.',
      placement: 'bottom',
    },
  ],

  seller: [
    {
      id: 'seller-profile',
      role: 'seller',
      view: 'seller',
      subTab: 'profile',
      targetSelector: '[data-tour="seller-profile-card"]',
      title: 'Set Up Your Seller Profile',
      description:
        'Complete your farm or wholesale market name, phone number, and primary city so buyers and riders can verify your harvest origin.',
      placement: 'right',
      allowInteraction: true,
    },
    {
      id: 'seller-list-produce',
      role: 'seller',
      view: 'seller',
      subTab: 'post',
      targetSelector: '[data-tour="seller-ai-quickfill"]',
      title: 'List Fruits & Vegetables',
      description:
        'Publish a new harvest lot in seconds. Describe your produce in plain text for AI Quick-Fill or enter your lot title and category below.',
      placement: 'bottom',
      allowInteraction: true,
      interactionHint: 'Try typing a harvest description or clicking Publish when ready.',
    },
    {
      id: 'seller-pricing-inventory',
      role: 'seller',
      view: 'seller',
      subTab: 'post',
      targetSelector: '[data-tour="seller-pricing-inventory"]',
      title: 'Manage Prices & Inventory',
      description:
        'Set weight in kilograms, NPR/kg pricing, pickup dates, ripeness period, and cold-storage or chemical-free disclosures.',
      placement: 'top',
      allowInteraction: true,
    },
    {
      id: 'seller-overview-matches',
      role: 'seller',
      view: 'seller',
      subTab: 'overview',
      targetSelector: '[data-tour="seller-overview-list"]',
      title: 'Manage Active Lots & Trucks',
      description:
        'Track all your published produce lots and review compatible returning trucks scored by route fit, capacity, and cold-chain readiness.',
      placement: 'bottom',
    },
    {
      id: 'seller-prepare-orders',
      role: 'seller',
      view: 'seller',
      subTab: 'bookings',
      targetSelector: '[data-tour="seller-pickup-otp"]',
      title: 'Orders & Pickup Code',
      description:
        'Accept driver bids, open Live Truck Tracking, and share your 4-digit Pickup Code once the truck arrives.',
      placement: 'bottom',
    },
    {
      id: 'seller-monitor-delivery',
      role: 'seller',
      view: 'marketplace',
      subTab: 'tracking',
      targetSelector: '[data-tour="marketplace-tracking-panel"]',
      title: 'Monitor Delivery Progress',
      description:
        'Follow live transit checkpoints, ETA updates, and message or video call the rider anytime until delivery is confirmed.',
      placement: 'right',
    },
  ],

  operator: [
    {
      id: 'operator-open-offers',
      role: 'operator',
      view: 'operator',
      subTab: 'offers',
      targetSelector: '[data-tour="operator-first-offer"]',
      fallbackSelector: '[data-tour="operator-offers-feed"]',
      title: 'Accept or Bid on Live Seller Offers',
      description:
        'Browse open produce offers posted by sellers. Tap Accept to lock the fare immediately or send a Counter Fare.',
      placement: 'bottom',
      allowInteraction: true,
      interactionHint: 'Accept an offer or send a counter fare directly.',
    },
    {
      id: 'operator-kyc-profile',
      role: 'operator',
      view: 'operator',
      subTab: 'verify',
      targetSelector: '[data-tour="operator-kyc-form"]',
      title: 'Driver Profile & KYC',
      description:
        'Verify your Driving License, Nagarikta number, and truck plate to unlock deliveries.',
      placement: 'bottom',
      allowInteraction: true,
    },
    {
      id: 'operator-register-fleet',
      role: 'operator',
      view: 'operator',
      subTab: 'fleet',
      targetSelector: '[data-tour="operator-fleet-form"]',
      title: 'Register Your Truck',
      description:
        'Add your truck payload capacity, base city, and cold-chain support.',
      placement: 'right',
      allowInteraction: true,
    },
    {
      id: 'operator-set-availability',
      role: 'operator',
      view: 'operator',
      subTab: 'schedule',
      targetSelector: '[data-tour="operator-schedule-form"]',
      title: 'Set Return Route',
      description:
        'Publish your return corridor, available kg space, and per-kg rate.',
      placement: 'right',
      allowInteraction: true,
    },
    {
      id: 'operator-accept-collect',
      role: 'operator',
      view: 'operator',
      subTab: 'bookings',
      targetSelector: '[data-tour="operator-trip-card"]',
      title: 'Collect & Verify Pickup',
      description:
        'Complete the 4-point hygiene check and enter the seller’s 4-digit Pickup Code at loading.',
      placement: 'bottom',
      allowInteraction: true,
    },
    {
      id: 'operator-deliver-otp',
      role: 'operator',
      view: 'operator',
      subTab: 'bookings',
      targetSelector: '[data-tour="operator-delivery-action"]',
      fallbackSelector: '[data-tour="operator-trip-card"]',
      title: 'Deliver & Complete Trip',
      description:
        'Send live location pings on the highway and enter the customer’s 4-digit Delivery Code at drop-off.',
      placement: 'top',
    },
    {
      id: 'operator-track-completed',
      role: 'operator',
      view: 'operator',
      subTab: 'bookings',
      targetSelector: '[data-tour="operator-earnings-kpi"]',
      title: 'Track Completed Deliveries',
      description:
        'Monitor your settled trip earnings, bonus wallet credits, and available return capacity right from your top rider summary.',
      placement: 'bottom',
    },
  ],
};
