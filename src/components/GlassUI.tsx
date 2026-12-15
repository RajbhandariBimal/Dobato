import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

export const EASE_OUT_IOS: [number, number, number, number] = [0.16, 1, 0.3, 1];

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
}

interface GlassSegmentedTabsProps<T extends string> {
  items: SegmentedTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
}

export function GlassSegmentedTabs<T extends string>({
  items,
  activeId,
  onChange,
  layoutId,
  className = '',
}: GlassSegmentedTabsProps<T>) {
  return (
    <div
      className={`glass-segmented inline-flex flex-wrap items-center gap-1 p-1 rounded-[3px] ${className}`}
      role="tablist"
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-[2px] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6A7F4B] ${
              isActive
                ? 'text-[#EEF0E3] dark:text-[#1B2A1F]'
                : 'text-[#47584A] dark:text-[#C8D3B3] hover:text-[#1B2A1F] dark:hover:text-[#EEF0E3]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 440, damping: 35, mass: 0.75 }}
                className="absolute inset-0 rounded-[2px] bg-[#22332A] dark:bg-[#D3DB9E]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface GlassViewTransitionProps {
  viewKey: string;
  children: React.ReactNode;
  className?: string;
}

export const GlassViewTransition: React.FC<GlassViewTransitionProps> = ({
  viewKey,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={viewKey}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.2, ease: EASE_OUT_IOS }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const GlassModal: React.FC<GlassModalProps> = ({
  open,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 bg-[#111A14]/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: EASE_OUT_IOS }}
            className={`glass-popover rounded-[4px] w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto text-[#1B2A1F] dark:text-[#EEF0E3]`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
