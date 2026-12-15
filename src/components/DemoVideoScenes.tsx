import React from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Package,
  Shield,
  Truck,
} from 'lucide-react';
import { EASE_OUT_IOS } from './GlassUI';

interface DemoVideoScenesProps {
  chapterId: string;
  progress: number; // 0..1 within current chapter
}

const CITY_POINTS = [
  { id: 'ktm', name: 'Kathmandu', x: 58, y: 54 },
  { id: 'mug', name: 'Mugling', x: 46, y: 47 },
  { id: 'pkr', name: 'Pokhara', x: 36, y: 39 },
  { id: 'cht', name: 'Chitwan', x: 44, y: 63 },
  { id: 'btw', name: 'Butwal', x: 30, y: 57 },
  { id: 'brt', name: 'Biratnagar', x: 84, y: 74 },
];

export const DemoVideoScenes: React.FC<DemoVideoScenesProps> = ({ chapterId, progress }) => {
  const stepPhase = progress < 0.35 ? 0 : progress < 0.7 ? 1 : 2;

  if (chapterId === 'farmer-hardships') {
    const hardships = [
      {
        title: 'Fresh Crops Spoiling & Wasted',
        detail: 'Apples, tomatoes, and seasonal harvests rot at collection points before reaching wholesale markets.',
        icon: Clock,
        active: stepPhase === 0,
      },
      {
        title: 'No Reliable Official Couriers',
        detail: 'Rural corridors lack verified freight carriers with dependable schedules, cold-chain care, or tracking.',
        icon: AlertTriangle,
        active: stepPhase === 1,
      },
      {
        title: 'Prohibitive Full-Truck & Middleman Costs',
        detail: 'Hiring an entire empty truck is unaffordable, forcing farmers to accept low farm-gate prices.',
        icon: Package,
        active: stepPhase === 2,
      },
    ];

    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
        <div className="grid grid-cols-12 gap-6 h-full items-center">
          <div className="col-span-7 space-y-3.5">
            <div className="text-xs font-semibold text-amber-800">
              The Reality for Rural Farmers &amp; Growers
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 leading-tight [text-wrap:balance]">
              Great Harvests Shouldn&apos;t Go to Waste.
            </h2>

            <div className="space-y-2.5 pt-1">
              {hardships.map((item) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.title}
                    animate={{ scale: item.active ? 1.02 : 1 }}
                    transition={{ duration: 0.22, ease: EASE_OUT_IOS }}
                    className={`rounded-xl p-3 flex items-start gap-3 transition-colors ${
                      item.active ? 'glass-dark text-white' : 'glass-panel text-slate-950'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        item.active ? 'bg-amber-400/20 text-amber-300' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">{item.title}</div>
                      <div
                        className={`text-[11px] leading-snug mt-0.5 ${
                          item.active ? 'text-slate-200' : 'text-slate-700'
                        }`}
                      >
                        {item.detail}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          <div className="col-span-5 h-full max-h-[330px]">
            <div className="glass-panel h-full rounded-2xl overflow-hidden relative bg-slate-900">
              <motion.img
                src="/src/assets/images/cargo_mustang_apples_1796460405794.jpg"
                alt="Freshly harvested Mustang apples waiting for highway transport"
                referrerPolicy="no-referrer"
                animate={{ scale: 1 + progress * 0.05 }}
                transition={{ duration: 0.2, ease: 'linear' }}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 p-3 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/15 text-white space-y-1">
                <div className="text-[11px] font-mono font-bold text-amber-300">
                  Mustang &amp; Rural Hills → Kathmandu
                </div>
                <div className="text-xs font-semibold text-white">
                  Perishable produce stranded without verified couriers
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (chapterId === 'intro') {
    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
        <div className="grid grid-cols-12 gap-6 h-full items-center">
          <div className="col-span-6 space-y-4">
            <img
              src="/assets/aistudio/image_172eaead.png"
              alt="Dobato"
              className="h-9 w-auto object-contain"
            />
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 leading-tight [text-wrap:balance]">
              Stop Sending Trucks Back Empty.
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              Nepal&apos;s shared-capacity freight network turns empty return legs into affordable transport and operator revenue.
            </p>

            {/* Animated Return Leg Transformation */}
            <div className="space-y-2.5 pt-2">
              <div className="glass-panel rounded-xl p-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-950">Outbound · Kathmandu → Pokhara</div>
                  <div className="text-slate-600">Full commercial load · 205 km</div>
                </div>
                <span className="font-mono font-bold text-slate-900">100% Full</span>
              </div>

              <motion.div
                animate={{
                  scale: stepPhase >= 1 ? 1.02 : 1,
                  borderColor: stepPhase >= 1 ? 'rgba(15, 118, 110, 0.45)' : 'rgba(255,255,255,0.85)',
                }}
                className={`rounded-xl p-3 flex items-center justify-between text-xs transition-colors ${
                  stepPhase >= 1 ? 'glass-dark text-white' : 'glass-panel text-slate-950'
                }`}
              >
                <div>
                  <div className="font-semibold">
                    Return · Pokhara → Kathmandu
                  </div>
                  <div className={stepPhase >= 1 ? 'text-teal-300' : 'text-amber-800 font-semibold'}>
                    {stepPhase >= 1 ? 'Dobato Matched: Mustang Apples · 1,500 kg' : 'Previously returning empty (0% earned)'}
                  </div>
                </div>
                <span className={`font-mono font-bold ${stepPhase >= 1 ? 'text-teal-300' : 'text-amber-800'}`}>
                  {stepPhase >= 1 ? '+NPR 14,500' : 'NPR 0'}
                </span>
              </motion.div>
            </div>
          </div>

          <div className="col-span-6 h-full max-h-[320px]">
            <div className="glass-panel h-full rounded-2xl overflow-hidden relative bg-slate-900">
              <motion.img
                src="/src/assets/images/hero_nepal_highway_truck_1796460406038.jpg"
                alt="Nepal highway freight truck"
                referrerPolicy="no-referrer"
                animate={{ scale: 1 + progress * 0.06 }}
                transition={{ duration: 0.2, ease: 'linear' }}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 p-3 rounded-xl bg-slate-950/70 backdrop-blur-md border border-white/15 text-white flex items-center justify-between text-xs">
                <span className="font-semibold">Pokhara ↔ Kathmandu · Return Network</span>
                <span className="font-mono text-teal-300 font-bold">Every Journey Earns</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (chapterId === 'roles') {
    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-teal-800">Role Entry Gate &amp; Localization</div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
              Choose Your Workspace
            </h3>
          </div>
          <div className="glass-segmented p-1 rounded-xl inline-flex items-center gap-1 text-xs font-semibold">
            <span className={`px-3 py-1 rounded-lg ${stepPhase < 2 ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-700'}`}>
              English
            </span>
            <span className={`px-3 py-1 rounded-lg ${stepPhase === 2 ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-700'}`}>
              नेपाली
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 my-auto py-2">
          {[
            {
              title: 'Customer',
              desc: 'Post cargo, compare return rates, book & track.',
              icon: Package,
              active: stepPhase === 0,
              dark: false,
            },
            {
              title: 'Transport Operator',
              desc: 'Register trucks, publish return routes & check in.',
              icon: Truck,
              active: stepPhase === 1,
              dark: false,
            },
            {
              title: 'Admin Console',
              desc: 'Verify fleets, review bluebooks & oversee safety.',
              icon: Shield,
              active: stepPhase === 2,
              dark: true,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                animate={{ y: card.active ? -4 : 0, scale: card.active ? 1.02 : 1 }}
                transition={{ duration: 0.25, ease: EASE_OUT_IOS }}
                className={`rounded-2xl p-4 flex flex-col justify-between ${
                  card.dark ? 'glass-dark text-white' : 'glass-panel text-slate-950'
                } ${card.active ? 'ring-2 ring-teal-600' : ''}`}
              >
                <div>
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      card.dark ? 'bg-teal-400/20 text-teal-300' : 'bg-teal-700/10 text-teal-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="mt-3 font-display font-bold text-sm">{card.title}</div>
                  <p className={`mt-1 text-[11px] leading-relaxed ${card.dark ? 'text-slate-200' : 'text-slate-700'}`}>
                    {card.desc}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-current/10 flex items-center justify-between text-[11px] font-semibold">
                  <span>{card.active ? 'Selected' : 'Enter'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="glass-panel-subtle rounded-xl px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800">
            {stepPhase === 2 ? 'हरेक यात्राले कमाउनुपर्छ · दोबाटो' : 'Dual Calendar Built-In'}
          </span>
          <span className="font-mono font-semibold text-teal-800">
            Dec 8, 2026 · Mangsir 22, 2083 BS
          </span>
        </div>
      </div>
    );
  }

  if (chapterId === 'corridors') {
    const truckX = 36 + (58 - 36) * Math.min(1, progress * 1.1);
    const truckY = 39 + (54 - 39) * Math.min(1, progress * 1.1);
    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 grid grid-cols-12 gap-5 items-center">
        <div className="col-span-7 glass-panel rounded-2xl overflow-hidden h-full max-h-[330px] flex flex-col">
          <div className="glass-dark px-4 py-2.5 text-white flex items-center justify-between text-xs">
            <span className="font-semibold">Live Nepal Corridor Map · BA 2 KHA 4812</span>
            <span className="font-mono text-teal-300">48 km/h · Prithvi Hwy</span>
          </div>
          <div className="relative flex-1 bg-slate-100">
            <svg viewBox="0 0 100 90" className="w-full h-full">
              <path
                d="M 10,30 Q 32,20 55,30 T 92,48 L 88,82 Q 52,85 20,72 Z"
                fill="#e2e8f0"
                stroke="#94a3b8"
                strokeWidth="0.6"
              />
              {/* Highway lines */}
              <polyline
                points="30,57 44,63 46,47 58,54 84,74"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="1.2"
                strokeDasharray="2 1.5"
              />
              <polyline
                points="36,39 46,47 58,54"
                fill="none"
                stroke="#0f766e"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {CITY_POINTS.map((c) => (
                <g key={c.id}>
                  <circle cx={c.x} cy={c.y} r="2" fill="#0f172a" />
                  <text
                    x={c.x}
                    y={c.y - 3.5}
                    textAnchor="middle"
                    fontSize="3.4"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {c.name}
                  </text>
                </g>
              ))}
              {/* Moving Truck */}
              <g transform={`translate(${truckX}, ${truckY})`}>
                <circle r="3.6" fill="#0f766e" stroke="#ffffff" strokeWidth="1" />
                <circle r="1.3" fill="#eab308" />
              </g>
            </svg>
          </div>
        </div>

        <div className="col-span-5 glass-panel rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold text-teal-800">Price Estimator</div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="glass-panel-subtle p-2 rounded-lg">
              <div className="text-[10px] text-slate-600">Pickup</div>
              <div className="font-semibold text-slate-950">Pokhara</div>
            </div>
            <div className="glass-panel-subtle p-2 rounded-lg">
              <div className="text-[10px] text-slate-600">Delivery</div>
              <div className="font-semibold text-slate-950">Kathmandu</div>
            </div>
            <div className="glass-panel-subtle p-2 rounded-lg">
              <div className="text-[10px] text-slate-600">Weight</div>
              <div className="font-mono font-bold text-slate-950">1,500 kg</div>
            </div>
            <div className="glass-panel-subtle p-2 rounded-lg">
              <div className="text-[10px] text-slate-600">Vehicle</div>
              <div className="font-semibold text-slate-950">Medium Truck</div>
            </div>
          </div>

          <div className="glass-dark text-white rounded-xl p-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-300">Estimated Rate · 205 km</div>
              <div className="font-mono text-lg font-bold text-teal-300">NPR 12,000</div>
            </div>
            <div className="text-right font-mono text-[11px] text-slate-200">
              ~NPR 8/kg
            </div>
          </div>

          {stepPhase >= 1 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-panel-subtle p-2.5 rounded-xl flex items-center justify-between text-xs"
            >
              <div>
                <div className="font-bold text-slate-950">Tata LPT 1109 · BA 2 KHA 4812</div>
                <div className="text-[11px] text-slate-700">3,500 kg open · Gandaki Freight</div>
              </div>
              <span className="font-mono font-bold text-teal-800">96% Match</span>
            </motion.div>
          )}
        </div>
      </div>
    );
  }

  if (chapterId === 'marketplace') {
    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-teal-800">Dobato Marketplace</div>
            <h3 className="font-display text-xl font-bold text-slate-950">
              {stepPhase < 2 ? 'Filter Available Return Vehicles' : 'Track Shipment · TRK-NP-2083-1042'}
            </h3>
          </div>
          <div className="glass-segmented p-1 rounded-xl flex gap-1 text-[11px] font-semibold">
            <span className={`px-2.5 py-1 rounded-lg ${stepPhase === 0 ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-700'}`}>
              Vehicles (6)
            </span>
            <span className={`px-2.5 py-1 rounded-lg ${stepPhase === 1 ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-700'}`}>
              Open Cargo (4)
            </span>
            <span className={`px-2.5 py-1 rounded-lg ${stepPhase === 2 ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-700'}`}>
              Track Shipment
            </span>
          </div>
        </div>

        {stepPhase < 2 ? (
          <div className="grid grid-cols-3 gap-4 flex-1 items-stretch">
            {[
              {
                img: '/src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
                plate: 'BA 2 KHA 4812',
                route: 'Pokhara → Kathmandu',
                cap: '3,500 kg open',
                price: 'NPR 8/kg',
              },
              {
                img: '/src/assets/images/vehicle_refrigerated_van_1796460405614.jpg',
                plate: 'GA 1 KHA 9034',
                route: 'Chitwan → Kathmandu',
                cap: '2,200 kg open · Cold',
                price: 'NPR 11/kg',
              },
              {
                img: '/src/assets/images/cargo_mustang_apples_1796460405794.jpg',
                plate: 'CARGO · 1,500 kg',
                route: 'Pokhara → Kathmandu',
                cap: 'Mustang Apples',
                price: 'Budget NPR 14,000',
              },
            ].map((item, idx) => (
              <div
                key={item.plate}
                className={`glass-panel rounded-2xl overflow-hidden flex flex-col justify-between ${
                  stepPhase === 1 && idx === 2 ? 'ring-2 ring-teal-600' : ''
                }`}
              >
                <div className="h-28 bg-slate-200 overflow-hidden">
                  <img
                    src={item.img}
                    alt={item.route}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3 space-y-1">
                  <div className="font-mono text-[10px] font-bold text-teal-800">{item.plate}</div>
                  <div className="font-display font-bold text-xs text-slate-950">{item.route}</div>
                  <div className="text-[11px] text-slate-700">{item.cap}</div>
                  <div className="pt-2 border-t border-slate-900/10 flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-slate-950">{item.price}</span>
                    <span className="font-semibold text-teal-800">Book →</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-panel rounded-2xl p-5 grid grid-cols-12 gap-5 items-center flex-1"
          >
            <div className="col-span-7 space-y-2.5">
              <div className="font-mono text-xs font-bold text-teal-800">TRK-NP-2083-1042 · IN TRANSIT</div>
              <div className="font-display text-base font-bold text-slate-950">
                Mustang Apples (60 Crates) · Pokhara → Kathmandu
              </div>
              <div className="space-y-2 text-xs pt-1">
                <div className="flex justify-between border-b border-slate-900/10 pb-1.5">
                  <span className="font-semibold text-slate-950">In Transit · Mugling Checkpost</span>
                  <span className="text-slate-600 font-mono">Manual Driver Check-In</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-800">Picked Up · Pokhara Agro Yard</span>
                  <span className="text-slate-600 font-mono">07:15 AM</span>
                </div>
              </div>
            </div>
            <div className="col-span-5 glass-dark text-white rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-teal-300 font-semibold">
                <MapPin className="w-3.5 h-3.5" />
                <span>Last Reported Location</span>
              </div>
              <div className="font-display text-lg font-bold">Mugling Junction</div>
              <div className="text-slate-300 text-[11px]">ETA Kathmandu: 16:30 · 95 km remaining</div>
            </div>
          </motion.div>
        )}
      </div>
    );
  }

  if (chapterId === 'customer') {
    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-teal-800">Customer Workspace</div>
            <h3 className="font-display text-xl font-bold text-slate-950">
              Post Cargo, Match Vehicles &amp; Negotiate
            </h3>
          </div>
          <div className="font-mono text-xs font-bold text-slate-900">
            Budget: NPR 14,000
          </div>
        </div>

        <div className="grid grid-cols-12 gap-5 items-stretch flex-1">
          <div className="col-span-5 glass-panel rounded-2xl p-4 space-y-2.5 text-xs">
            <div className="font-bold text-slate-950">Cargo Request Posted</div>
            <div className="font-display text-sm font-bold text-teal-800">Mustang Apples · 1,500 kg</div>
            <div className="text-slate-700">Pokhara → Kathmandu · 6.0 m³ · Perishable</div>
            <div className="pt-2 border-t border-slate-900/10 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Pickup</span>
                <span className="font-semibold text-slate-950">Dec 8 · Mangsir 22</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Handling</span>
                <span className="font-semibold text-slate-950">Ventilated Crates</span>
              </div>
            </div>
          </div>

          <div className="col-span-7 space-y-3">
            <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-950">Isuzu NPR 75 · BA 3 KHA 7120</div>
                <div className="text-[11px] text-slate-700">Gandaki Freight · 3,000 kg available</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-sm font-bold text-teal-800">96% Match</div>
                <div className="font-mono text-xs text-slate-800">Est. NPR 12,000</div>
              </div>
            </div>

            <motion.div
              animate={{ opacity: stepPhase >= 1 ? 1 : 0.45, y: stepPhase >= 1 ? 0 : 4 }}
              className="glass-dark text-white rounded-2xl p-4 flex items-center justify-between"
            >
              <div>
                <div className="text-[11px] text-teal-300 font-semibold">
                  {stepPhase === 2 ? 'Booking Confirmed · Delivery Verified' : 'Direct NPR Offer & Negotiation'}
                </div>
                <div className="font-mono text-base font-bold mt-0.5">Agreed Rate: NPR 12,500</div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{stepPhase === 2 ? 'Completed' : 'Booked'}</span>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    );
  }

  if (chapterId === 'operator') {
    return (
      <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-teal-800">Transport Operator Workspace</div>
            <h3 className="font-display text-xl font-bold text-slate-950">
              Fleet Capacity, Live Chat &amp; Driver Check-Ins
            </h3>
          </div>
          <span className="font-mono text-xs font-bold text-teal-800">Verified Company</span>
        </div>

        <div className="grid grid-cols-12 gap-5 flex-1 items-stretch">
          <div className="col-span-7 glass-dark text-white rounded-2xl p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs font-semibold text-teal-300">Your Next Return Journey</div>
              <div className="font-display text-lg font-bold mt-0.5">Return: Pokhara → Kathmandu</div>
              <div className="text-[11px] text-slate-300 mt-0.5">BA 2 KHA 4812 · Outbound Kathmandu → Pokhara</div>
            </div>

            <div className="my-3 p-3 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-300 text-[11px]">Remaining Capacity (Atomic Lock)</div>
                <div className="font-mono text-base font-bold text-teal-300 mt-0.5">
                  {stepPhase >= 1 ? '1,500 kg open (1,500 kg booked)' : '3,000 kg open'}
                </div>
              </div>
              <span className="font-mono font-bold text-white">+NPR 12,500</span>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-200 pt-2 border-t border-white/15">
              <span>Driver Check-In: Crossed Mugling Bridge</span>
              <span className="font-mono text-teal-300 font-semibold">In Transit</span>
            </div>
          </div>

          <div className="col-span-5 glass-panel rounded-2xl p-4 flex flex-col justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-950 pb-2 border-b border-slate-900/10">
              <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
              <span>Real-Time WebSocket Chat</span>
            </div>
            <div className="space-y-2 py-2 text-xs">
              <div className="glass-panel-subtle p-2.5 rounded-xl text-slate-900">
                Can you load 60 crates at Prithvi Chowk at 7 AM?
              </div>
              <motion.div
                animate={{ opacity: stepPhase >= 1 ? 1 : 0.4 }}
                className="glass-dark text-white p-2.5 rounded-xl ml-4"
              >
                Yes — locked capacity &amp; NPR 12,500 confirmed.
              </motion.div>
            </div>
            <div className="text-[11px] font-mono text-teal-800 font-semibold">
              Tracking ID: TRK-NP-2083-1042
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Scene 7: admin
  return (
    <div className="w-full h-full dobato-glass-canvas p-6 sm:p-8 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold text-teal-800 inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Dobato Central Control Panel</span>
          </div>
          <h3 className="font-display text-xl font-bold text-slate-950">
            Fleet Verification, Safety &amp; Corridor Analytics
          </h3>
        </div>
        <span className="font-mono text-xs font-bold text-slate-950">Passcode Protected</span>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Active Vehicles', val: '12', accent: false },
          { label: 'Completed Trips', val: '28', accent: false },
          { label: 'Open Disputes', val: '0', accent: false },
          { label: 'Confirmed GMV', val: 'NPR 4,85,000', accent: true },
        ].map((k) => (
          <div key={k.label} className="glass-panel rounded-xl p-3">
            <div className="text-[10px] font-semibold text-slate-600">{k.label}</div>
            <div className={`font-mono text-base font-bold mt-0.5 ${k.accent ? 'text-teal-800' : 'text-slate-950'}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-4 flex-1 items-stretch">
        <div className="col-span-6 glass-panel rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-950">Verification Queue</div>
          <div className="glass-panel-subtle p-2.5 rounded-xl flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-slate-950">BA 3 KHA 7120 · Bluebook</div>
              <div className="text-[11px] text-slate-600">Gandaki Freight Pvt. Ltd.</div>
            </div>
            <span className="px-2 py-1 rounded-lg bg-teal-700 text-white text-[10px] font-semibold inline-flex items-center gap-1">
              <Check className="w-3 h-3" />
              <span>Approved</span>
            </span>
          </div>
          <div className="glass-panel-subtle p-2.5 rounded-xl flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-slate-950">Cargo &amp; Dispute Moderation</div>
              <div className="text-[11px] text-slate-600">Review flagged listings &amp; delays</div>
            </div>
            <span className="font-mono text-[11px] font-bold text-teal-800">Clear</span>
          </div>
        </div>

        <div className="col-span-6 glass-dark text-white rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-teal-300">Popular Dobato Corridors</div>
          {[
            { name: 'Pokhara ↔ Kathmandu', pct: 92 },
            { name: 'Chitwan ↔ Kathmandu', pct: 76 },
            { name: 'Butwal ↔ Kathmandu', pct: 64 },
          ].map((c) => (
            <div key={c.name} className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>{c.name}</span>
                <span className="font-mono text-teal-300">{c.pct}% util</span>
              </div>
              <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div className="h-full bg-teal-400" style={{ width: `${c.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
