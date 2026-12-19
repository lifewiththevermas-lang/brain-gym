import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { audioService } from '../../services/audioService';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
}

interface CustomDropdownProps<T extends string = string> {
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  value: T;
  options: ReadonlyArray<DropdownOption<T>>;
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  menuMinWidth?: number;
  accent?: 'indigo' | 'teal';
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export function CustomDropdown<T extends string = string>({
  id,
  ariaLabel,
  ariaLabelledBy,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  disabled = false,
  className = '',
  menuMinWidth = 200,
  accent = 'indigo',
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const [highlightedIndex, setHighlightedIndex] = useState<number>(selectedIndex);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const selectedOption = options.find((o) => o.value === value) ?? null;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const bottomMargin = vw < 1024 ? 76 : margin;
    const gap = 6;
    const desiredWidth = Math.min(vw - margin * 2, Math.max(rect.width, menuMinWidth));
    const estimatedHeight = Math.min(300, options.length * 46 + 16);

    const spaceBelow = vh - rect.bottom - bottomMargin - gap;
    const spaceAbove = rect.top - margin - gap;
    const flipUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const maxHeight = Math.max(120, Math.min(300, flipUp ? spaceAbove : spaceBelow));
    const left = Math.max(margin, Math.min(rect.left, vw - desiredWidth - margin));
    const top = flipUp
      ? Math.max(margin, rect.top - gap - Math.min(estimatedHeight, maxHeight))
      : rect.bottom + gap;

    setCoords({
      top,
      left,
      width: desiredWidth,
      maxHeight,
      placement: flipUp ? 'top' : 'bottom',
    });
  }, [menuMinWidth, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    setHighlightedIndex(
      Math.max(
        0,
        options.findIndex((o) => o.value === value)
      )
    );
  }, [open, options, updatePosition, value]);

  // Adjust exact top after menu mounts if flipped upward and actual height differs
  useLayoutEffect(() => {
    if (!open || !coords || coords.placement !== 'top' || !menuRef.current || !triggerRef.current) {
      return;
    }
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const menuHeight = menuRef.current.offsetHeight;
    const nextTop = Math.max(8, triggerRect.top - 6 - menuHeight);
    if (Math.abs(nextTop - coords.top) > 2) {
      setCoords((prev) => (prev ? { ...prev, top: nextTop } : prev));
    }
  }, [open, coords]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('orientationchange', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('orientationchange', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

  const commitSelection = (idx: number) => {
    const opt = options[idx];
    if (!opt) return;
    audioService.play('click');
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % Math.max(1, options.length));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % Math.max(1, options.length));
        break;
      case 'Home':
        e.preventDefault();
        setHighlightedIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setHighlightedIndex(Math.max(0, options.length - 1));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        commitSelection(highlightedIndex);
        break;
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  const ringClass =
    accent === 'teal'
      ? 'hover:border-primary-400 focus-visible:border-primary-500 focus-visible:ring-primary-500/30'
      : 'hover:border-indigo-400 focus-visible:border-indigo-500 focus-visible:ring-indigo-500/30';

  const activeItemClass =
    accent === 'teal'
      ? 'bg-primary-50 text-primary-900 font-bold'
      : 'bg-indigo-50 text-indigo-900 font-bold';

  const checkColorClass = accent === 'teal' ? 'text-primary-600' : 'text-indigo-600';

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          audioService.play('click');
          setOpen((v) => !v);
        }}
        onKeyDown={handleKeyDown}
        className={`flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl border bg-white px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-ink shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? accent === 'teal'
              ? 'border-primary-500 ring-2 ring-primary-500/25'
              : 'border-indigo-500 ring-2 ring-indigo-500/25'
            : 'border-slate-300'
        } ${ringClass}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            open ? `rotate-180 ${checkColorClass}` : 'text-slate-500'
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel ?? 'Options'}
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
            }}
            className="z-[90] overflow-y-auto rounded-xl border border-slate-200/90 bg-white py-1.5 shadow-elevated animate-pop-in"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => commitSelection(idx)}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs sm:text-sm transition-colors ${
                    isSelected
                      ? activeItemClass
                      : isHighlighted
                        ? 'bg-slate-100 text-ink font-semibold'
                        : 'text-slate-700 font-medium hover:bg-slate-50'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="block truncate text-[11px] font-normal text-slate-500">
                        {opt.description}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {opt.badge && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {opt.badge}
                      </span>
                    )}
                    {isSelected && (
                      <Check className={`h-4 w-4 shrink-0 ${checkColorClass}`} aria-hidden="true" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
