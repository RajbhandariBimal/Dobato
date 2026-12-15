import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MapPin, ChevronDown } from 'lucide-react';
import { NEPAL_CITIES } from '../shared/nepalData';
import { EASE_OUT_IOS } from './GlassUI';

interface CitySelectProps {
  label: string;
  value: string;
  onChange: (city: string) => void;
  placeholder?: string;
  allowCustom?: boolean;
  id?: string;
}

export const CitySelect: React.FC<CitySelectProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Select Nepal city...',
  allowCustom = true,
  id,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NEPAL_CITIES;
    return NEPAL_CITIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.province.toLowerCase().includes(q) ||
        c.nameNe.includes(q)
    );
  }, [query]);

  const exactMatch = NEPAL_CITIES.some(
    (c) => c.name.toLowerCase() === query.trim().toLowerCase()
  );

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-xs font-semibold text-[#47584A] dark:text-[#C8D3B3] mb-1.5">
        {label}
      </label>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="glass-input w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[3px] text-sm min-h-[42px]"
      >
        <span className="flex items-center gap-2 truncate">
          <MapPin className="w-4 h-4 text-[#3E5530] dark:text-[#D3DB9E] shrink-0" />
          <span
            className={
              value
                ? 'text-[#1B2A1F] dark:text-[#EEF0E3] font-medium truncate'
                : 'text-[#47584A]/70 dark:text-[#C8D3B3]/65 truncate'
            }
          >
            {value || placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#47584A] dark:text-[#C8D3B3] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15, ease: EASE_OUT_IOS }}
            className="glass-popover absolute z-40 mt-1.5 w-full rounded-[3px] overflow-hidden"
          >
            <div className="p-2 border-b border-[#1B2A1F]/15 dark:border-[#EEF0E3]/15">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search city or type custom..."
                className="glass-input w-full px-2.5 py-1.5 text-sm rounded-[2px]"
                autoFocus
              />
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-[#1B2A1F]/10 dark:divide-[#EEF0E3]/10">
              {filtered.map((city) => (
                <button
                  key={city.name}
                  type="button"
                  onClick={() => {
                    onChange(city.name);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between transition-colors ${
                    value === city.name
                      ? 'bg-[#3E5530] text-[#EEF0E3] dark:text-[#D3DB9E] font-semibold'
                      : 'text-[#1B2A1F] dark:text-[#EEF0E3] hover:bg-[#3E5530]/15 dark:hover:bg-[#3E5530]/55'
                  }`}
                >
                  <span>
                    {city.name}{' '}
                    <span
                      className={`text-xs ${
                        value === city.name ? 'text-[#D3DB9E]' : 'text-[#47584A] dark:text-[#C8D3B3]'
                      }`}
                    >
                      · {city.nameNe}
                    </span>
                  </span>
                  <span
                    className={`text-xs ${
                      value === city.name ? 'text-[#D3DB9E]' : 'text-[#47584A] dark:text-[#C8D3B3]'
                    }`}
                  >
                    {city.district}
                  </span>
                </button>
              ))}

              {allowCustom && query.trim().length >= 2 && !exactMatch && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(query.trim());
                    setOpen(false);
                    setQuery('');
                  }}
                  className="w-full text-left px-3 py-2.5 text-sm bg-[#3E5530] text-[#EEF0E3] dark:text-[#D3DB9E] hover:bg-[#6A7F4B] font-semibold"
                >
                  Use custom route city: &ldquo;{query.trim()}&rdquo;
                </button>
              )}

              {filtered.length === 0 && !allowCustom && (
                <div className="px-3 py-3 text-xs text-[#47584A] dark:text-[#C8D3B3]">No matching Nepal hub found.</div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
