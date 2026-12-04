'use client';

import type React from 'react';
import { Delete } from 'lucide-react';
import { PIN_LENGTH } from '../schemas/authSchema';

export interface PinKeypadProps {
  readonly value: string;
  readonly disabled: boolean;
  readonly clearLabel: string;
  readonly backspaceLabel: string;
  readonly onDigit: (digit: string) => void;
  readonly onBackspace: () => void;
  readonly onClear: () => void;
  readonly onFocusInput: () => void;
}

const KEYPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['CLEAR', '0', 'BACKSPACE'],
];

export const PinKeypad: React.FC<PinKeypadProps> = ({
  value,
  disabled,
  clearLabel,
  backspaceLabel,
  onDigit,
  onBackspace,
  onClear,
  onFocusInput,
}) => {
  return (
    <>
      <div
        className="mt-3 grid grid-cols-4 gap-2.5"
        aria-hidden="true"
        onClick={onFocusInput}
      >
        {Array.from({ length: PIN_LENGTH }, (_, index) => {
          const isFilled = index < value.length;
          return (
            <div
              key={index}
              className={`flex h-12 items-center justify-center rounded-xl border transition-all ${
                isFilled
                  ? 'border-teal-400/70 bg-teal-500/15 shadow-sm shadow-teal-500/20'
                  : 'border-slate-800 bg-slate-900/80'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full transition-transform ${
                  isFilled ? 'scale-100 bg-teal-300' : 'scale-75 bg-slate-700'
                }`}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {KEYPAD_ROWS.flat().map((key) => {
          if (key === 'CLEAR') {
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={onClear}
                aria-label={clearLabel}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 text-xs font-mono uppercase tracking-wider text-slate-400 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-40 cursor-pointer"
              >
                C
              </button>
            );
          }

          if (key === 'BACKSPACE') {
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={onBackspace}
                aria-label={backspaceLabel}
                className="flex h-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-40 cursor-pointer"
              >
                <Delete className="h-4 w-4" aria-hidden="true" />
              </button>
            );
          }

          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onDigit(key)}
              aria-label={key}
              className="flex h-12 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/85 text-lg font-mono font-semibold text-slate-100 transition-colors hover:border-teal-500/40 hover:bg-slate-800/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-40 cursor-pointer"
            >
              {key}
            </button>
          );
        })}
      </div>
    </>
  );
};
