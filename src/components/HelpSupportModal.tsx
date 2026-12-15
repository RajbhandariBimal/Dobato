import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gift,
  HelpCircle,
  Mail,
  Phone,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TRUST_SUPPORT_CONTACT } from '../shared/nepalData';
import { GlassModal } from './GlassUI';

interface HelpSupportModalProps {
  open: boolean;
  onClose: () => void;
}

export const HelpSupportModal: React.FC<HelpSupportModalProps> = ({ open, onClose }) => {
  const { dbUser, apiFetch } = useAuth();
  const [sosNote, setSosNote] = useState('');
  const [sosLocation, setSosLocation] = useState('Prithvi Highway · Mugling');
  const [sosBusy, setSosBusy] = useState(false);
  const [sosConfirmed, setSosConfirmed] = useState<string | null>(null);
  const [sosError, setSosError] = useState('');

  const handleEmergencySos = async () => {
    setSosError('');
    setSosConfirmed(null);
    if (!dbUser) {
      setSosConfirmed(
        `Emergency dispatch alert ready. Call ${TRUST_SUPPORT_CONTACT.driverEmergencyHotline} or Police ${TRUST_SUPPORT_CONTACT.nepalHighwayPolice}.`
      );
      return;
    }
    setSosBusy(true);
    try {
      await apiFetch('/api/support/emergency', {
        method: 'POST',
        body: JSON.stringify({
          locationName: sosLocation,
          message: sosNote.trim() || 'Driver roadside / cold-chain emergency assistance requested.',
        }),
      });
      setSosConfirmed(
        `SOS logged (#Dispatch Active). Hotline ${TRUST_SUPPORT_CONTACT.driverEmergencyHotline} notified.`
      );
      setSosNote('');
    } catch (err: any) {
      setSosError(err?.message || 'Unable to send SOS alert.');
    } finally {
      setSosBusy(false);
    }
  };

  return (
    <GlassModal open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="p-6 space-y-6 text-[#1B2A1F] dark:text-[#EEF0E3]">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1B2A1F]/18 dark:border-[#EEF0E3]/18">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[3px] bg-[#22332A] text-[#D3DB9E] flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-normal">Help, Trust &amp; Support</h2>
              <p className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                24/7 Dobato Nepal Dispatch &amp; Guidance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="p-1.5 rounded-[2px] text-[#47584A] dark:text-[#C8D3B3] hover:bg-[#E2E7D3] dark:hover:bg-[#22332A] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Concise Quick Guide */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="glass-panel-subtle p-3.5 space-y-1">
            <div className="text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E]">Seller</div>
            <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] leading-relaxed">
              Publish produce with ripeness &amp; storage tags, then share Pickup OTP with driver.
            </p>
          </div>
          <div className="glass-panel-subtle p-3.5 space-y-1">
            <div className="text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E]">
              Operator (Driver)
            </div>
            <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] leading-relaxed">
              Verify DL, Nagarikta &amp; Plate, pass Hygiene Check, verify Pickup &amp; Delivery OTPs.
            </p>
          </div>
          <div className="glass-panel-subtle p-3.5 space-y-1">
            <div className="text-xs font-bold text-[#3E5530] dark:text-[#D3DB9E]">Customer</div>
            <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] leading-relaxed">
              Order fresh produce, track interval-ping map &amp; ETA, confirm Delivery OTP, rate sellers.
            </p>
          </div>
        </div>

        {/* Rewards & Trust Badges */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="glass-panel-subtle p-4 flex items-start gap-3">
            <Gift className="w-5 h-5 text-[#6B4A2F] dark:text-[#D3DB9E] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold">NPR 500 + NPR 250 Rewards</div>
              <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                Every new account starts with NPR 500 credit. Use code{' '}
                <span className="font-semibold text-[#3E5530] dark:text-[#D3DB9E]">DOBATO500</span>{' '}
                for +NPR 250.
              </p>
            </div>
          </div>
          <div className="glass-panel-subtle p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#3E5530] dark:text-[#D3DB9E] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold">Hygiene &amp; Dual-OTP Handshake</div>
              <p className="text-xs text-[#47584A] dark:text-[#C8D3B3] mt-0.5">
                Every transit requires Pre-Trip Hygiene verification plus Pickup &amp; Delivery OTPs.
              </p>
            </div>
          </div>
        </div>

        {/* Driver Emergency SOS & Customer Care */}
        <div className="rounded-[4px] bg-[#6B4A2F]/15 dark:bg-red-950/35 border border-[#6B4A2F]/40 dark:border-red-500/35 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#6B4A2F] dark:text-red-300">
              <AlertTriangle className="w-4 h-4" />
              <span>Driver Emergency Contact &amp; Highway SOS</span>
            </div>
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span>Police: {TRUST_SUPPORT_CONTACT.nepalHighwayPolice}</span>
              <span>Ambulance: {TRUST_SUPPORT_CONTACT.ambulance}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={sosLocation}
              onChange={(e) => setSosLocation(e.target.value)}
              placeholder="Highway checkpoint / landmark"
              className="glass-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={sosNote}
              onChange={(e) => setSosNote(e.target.value)}
              placeholder="Issue (breakdown, landslide, cold-chain...)"
              className="glass-input px-3 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#3E5530] dark:text-[#D3DB9E]" />
                Care: <strong className="tabular-nums">{TRUST_SUPPORT_CONTACT.customerCarePhone}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#6B4A2F] dark:text-red-400" />
                SOS: <strong className="tabular-nums">{TRUST_SUPPORT_CONTACT.driverEmergencyHotline}</strong>
              </span>
            </div>
            <button
              type="button"
              disabled={sosBusy}
              onClick={handleEmergencySos}
              className="px-4 py-2 rounded-[2px] bg-[#6B4A2F] hover:bg-[#523722] dark:bg-red-700 dark:hover:bg-red-600 disabled:opacity-60 text-[#EEF0E3] text-xs font-bold transition-colors"
            >
              {sosBusy ? 'Dispatching SOS...' : 'Trigger Emergency SOS'}
            </button>
          </div>

          {sosConfirmed && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#3E5530] dark:text-[#D3DB9E] bg-[#C8D3B3]/40 dark:bg-[#22332A] border border-[#3E5530]/40 rounded-[2px] p-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{sosConfirmed}</span>
            </div>
          )}
          {sosError && <div className="text-xs font-semibold text-red-600 dark:text-red-300">{sosError}</div>}
        </div>

        {/* Large-Font Official Trust & Support Email */}
        <div className="surface-forest p-5 text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#D3DB9E]">
            <Mail className="w-4 h-4" />
            <span>Trust &amp; Customer Care Email</span>
          </div>
          <div className="font-editorial text-xl sm:text-2xl font-normal tracking-wide text-[#EEF0E3] break-all">
            {TRUST_SUPPORT_CONTACT.email}
          </div>
          <div className="text-xs text-[#C8D3B3]">
            Customer Care: <span className="tabular-nums text-[#EEF0E3]">{TRUST_SUPPORT_CONTACT.customerCarePhone}</span>
          </div>
        </div>
      </div>
    </GlassModal>
  );
};
