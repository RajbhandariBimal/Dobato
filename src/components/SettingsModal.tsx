import React from 'react';
import { CheckCircle2, Compass, Globe, Moon, RotateCcw, Settings, Sun, X } from 'lucide-react';
import { DobatoUserRole, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ROLE_DISPLAY_NAMES } from '../onboarding/tourSteps';
import { hasCompletedRoleTour } from '../onboarding/useOnboardingTour';
import { GlassModal } from './GlassUI';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  userKey?: string | number;
  activeRole?: DobatoUserRole;
  onRestartTour: (role?: DobatoUserRole) => void;
  onResetAllTours: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  userKey,
  activeRole = 'customer',
  onRestartTour,
  onResetAllTours,
}) => {
  const { dbUser, lang, setLang } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const roles: DobatoUserRole[] = ['customer', 'seller', 'operator'];
  const activeRoleLabel = ROLE_DISPLAY_NAMES[activeRole] || activeRole;

  return (
    <GlassModal open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <div className="p-6 space-y-6 text-[#1B2A1F] dark:text-[#EEF0E3]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1B2A1F]/18 dark:border-[#EEF0E3]/18">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[3px] bg-[#22332A] text-[#D3DB9E] flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-normal">Settings &amp; Onboarding</h2>
              <p className="text-xs text-[#47584A] dark:text-[#C8D3B3]">
                {dbUser ? `${dbUser.fullName} · Active Role: ${activeRoleLabel}` : 'Dobato Preferences'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-[2px] text-[#47584A] dark:text-[#C8D3B3] hover:bg-[#E2E7D3] dark:hover:bg-[#22332A] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Display & Language Preferences */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="glass-panel-subtle p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold">Appearance</div>
              <div className="text-[11px] text-[#47584A] dark:text-[#C8D3B3]">
                {theme === 'dark' ? 'Dark Pine Mode' : 'Warm Cream Mode'}
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3 py-1.5 glass-input rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#D3DB9E]" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#3E5530]" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>

          <div className="glass-panel-subtle p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold">Language</div>
              <div className="text-[11px] text-[#47584A] dark:text-[#C8D3B3]">
                {lang === 'en' ? 'English' : 'नेपाली'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ne' : 'en')}
              className="px-3 py-1.5 glass-input rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-[#3E5530] dark:text-[#D3DB9E]" />
              <span>{lang === 'en' ? 'नेपाली' : 'English'}</span>
            </button>
          </div>
        </div>

        {/* Guided Product Tour Controls */}
        <div className="surface-forest p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#D3DB9E]">
                <Compass className="w-4 h-4" />
                <span>Interactive Product Tour</span>
              </div>
              <p className="text-xs text-[#C8D3B3] leading-relaxed">
                Revisit the step-by-step walkthrough for your current role or launch another role&apos;s guide anytime.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onRestartTour(activeRole);
            }}
            className="w-full btn-framed-light py-2.5 px-4 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart {activeRoleLabel} Tutorial</span>
          </button>

          <div className="space-y-2 pt-2 border-t border-[#EEF0E3]/18">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C8D3B3]">
              Completion Status by Role
            </div>
            <div className="divide-y divide-[#EEF0E3]/12">
              {roles.map((role) => {
                const done = hasCompletedRoleTour(userKey, role);
                const label = ROLE_DISPLAY_NAMES[role];
                return (
                  <div key={role} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#EEF0E3]">{label}</span>
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#D3DB9E]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Completed</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#C8D3B3]">Not completed</span>
                      )}
                    </div>
                    {role === activeRole ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onRestartTour(role);
                        }}
                        className="text-[11px] font-semibold text-[#D3DB9E] hover:underline"
                      >
                        {done ? 'Replay' : 'Start'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#C8D3B3]/70">Switch role to run</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#EEF0E3]/18 text-[11px] text-[#C8D3B3]">
            <span>Completed tours never repeat automatically.</span>
            <button
              type="button"
              onClick={onResetAllTours}
              className="font-semibold text-[#D3DB9E] hover:underline"
            >
              Reset Saved Status
            </button>
          </div>
        </div>
      </div>
    </GlassModal>
  );
};
