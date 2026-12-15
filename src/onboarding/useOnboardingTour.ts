import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DobatoUserRole } from '../context/AuthContext';
import { TOUR_STEPS_BY_ROLE, TourStep } from './tourSteps';

const TOUR_STORAGE_KEY = 'dobato_onboarding_completed_v1';

interface CompletionStore {
  [userRoleKey: string]: {
    completedAt: string;
    skipped?: boolean;
  };
}

function readCompletionStore(): CompletionStore {
  try {
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCompletionStore(store: CompletionStore) {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function buildTourStorageKey(userKey: string | number | undefined, role: DobatoUserRole): string {
  const idPart = userKey ? String(userKey) : 'guest';
  return `${idPart}:${role}`;
}

export function hasCompletedRoleTour(userKey: string | number | undefined, role: DobatoUserRole): boolean {
  const store = readCompletionStore();
  return Boolean(store[buildTourStorageKey(userKey, role)]);
}

export function markRoleTourCompleted(
  userKey: string | number | undefined,
  role: DobatoUserRole,
  skipped = false
) {
  const store = readCompletionStore();
  store[buildTourStorageKey(userKey, role)] = {
    completedAt: new Date().toISOString(),
    skipped,
  };
  writeCompletionStore(store);
}

export function clearRoleTourCompletion(userKey: string | number | undefined, role?: DobatoUserRole) {
  if (!role) {
    const store = readCompletionStore();
    const prefix = `${userKey ? String(userKey) : 'guest'}:`;
    Object.keys(store).forEach((k) => {
      if (k.startsWith(prefix)) delete store[k];
    });
    writeCompletionStore(store);
    return;
  }
  const store = readCompletionStore();
  delete store[buildTourStorageKey(userKey, role)];
  writeCompletionStore(store);
}

interface UseOnboardingTourOptions {
  userKey?: string | number;
  activeRole?: DobatoUserRole;
  isAuthenticatedAndEntered: boolean;
  onNavigateForStep: (step: TourStep) => void;
}

export function useOnboardingTour({
  userKey,
  activeRole,
  isAuthenticatedAndEntered,
  onNavigateForStep,
}: UseOnboardingTourOptions) {
  const [isOpen, setIsOpen] = useState(false);
  const [tourRole, setTourRole] = useState<DobatoUserRole>('customer');
  const [stepIndex, setStepIndex] = useState(0);
  const [completionTick, setCompletionTick] = useState(0);

  // Track last auto-triggered key in current session so we never fire repeatedly within a mount
  const autoCheckedKeysRef = useRef<Set<string>>(new Set());

  const steps = useMemo(() => TOUR_STEPS_BY_ROLE[tourRole] || [], [tourRole]);
  const currentStep = steps[stepIndex] || null;

  const startTour = useCallback(
    (roleToStart: DobatoUserRole) => {
      const roleSteps = TOUR_STEPS_BY_ROLE[roleToStart] || [];
      if (roleSteps.length === 0) return;
      setTourRole(roleToStart);
      setStepIndex(0);
      setIsOpen(true);
      onNavigateForStep(roleSteps[0]);
    },
    [onNavigateForStep]
  );

  const restartTour = useCallback(
    (roleToRestart?: DobatoUserRole) => {
      const targetRole = roleToRestart || activeRole || 'customer';
      clearRoleTourCompletion(userKey, targetRole);
      autoCheckedKeysRef.current.add(buildTourStorageKey(userKey, targetRole));
      setCompletionTick((t) => t + 1);
      startTour(targetRole);
    },
    [activeRole, startTour, userKey]
  );

  const resetAllTours = useCallback(() => {
    clearRoleTourCompletion(userKey);
    autoCheckedKeysRef.current.clear();
    setCompletionTick((t) => t + 1);
  }, [userKey]);

  const closeAndPersist = useCallback(
    (skipped: boolean) => {
      markRoleTourCompleted(userKey, tourRole, skipped);
      autoCheckedKeysRef.current.add(buildTourStorageKey(userKey, tourRole));
      setCompletionTick((t) => t + 1);
      setIsOpen(false);
    },
    [tourRole, userKey]
  );

  const nextStep = useCallback(() => {
    if (stepIndex + 1 >= steps.length) {
      closeAndPersist(false);
      return;
    }
    const nextIdx = stepIndex + 1;
    setStepIndex(nextIdx);
    onNavigateForStep(steps[nextIdx]);
  }, [closeAndPersist, onNavigateForStep, stepIndex, steps]);

  const prevStep = useCallback(() => {
    if (stepIndex <= 0) return;
    const prevIdx = stepIndex - 1;
    setStepIndex(prevIdx);
    onNavigateForStep(steps[prevIdx]);
  }, [onNavigateForStep, stepIndex, steps]);

  const skipTour = useCallback(() => {
    closeAndPersist(true);
  }, [closeAndPersist]);

  // Auto-trigger on first successful login for the user's active role
  useEffect(() => {
    if (!isAuthenticatedAndEntered || !userKey || !activeRole) {
      return;
    }
    const key = buildTourStorageKey(userKey, activeRole);
    if (autoCheckedKeysRef.current.has(key)) return;
    autoCheckedKeysRef.current.add(key);

    if (!hasCompletedRoleTour(userKey, activeRole)) {
      const timer = window.setTimeout(() => {
        startTour(activeRole);
      }, 360);
      return () => window.clearTimeout(timer);
    }
  }, [activeRole, isAuthenticatedAndEntered, startTour, userKey]);

  // Close gracefully if user signs out
  useEffect(() => {
    if (!isAuthenticatedAndEntered && isOpen) {
      setIsOpen(false);
    }
  }, [isAuthenticatedAndEntered, isOpen]);

  const isCurrentRoleCompleted = useMemo(() => {
    void completionTick;
    if (!activeRole) return false;
    return hasCompletedRoleTour(userKey, activeRole);
  }, [activeRole, completionTick, userKey]);

  return {
    isOpen,
    tourRole,
    steps,
    stepIndex,
    currentStep,
    isCurrentRoleCompleted,
    startTour,
    restartTour,
    resetAllTours,
    nextStep,
    prevStep,
    skipTour,
  };
}
