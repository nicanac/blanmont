import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The type ramp adds two micro steps (--text-legend, --text-micro in globals.css).
// Declare them as font sizes, or twMerge reads text-legend as a colour and drops text-ink.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['legend', 'micro'] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
