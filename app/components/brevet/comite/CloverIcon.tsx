import React from 'react';

/** The mark of « Le Brevet du comité »: five petals around the club. */
export function CloverIcon({ className = 'h-5 w-5', ...props }: React.SVGProps<SVGSVGElement>): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} {...props}>
      {[0, 72, 144, 216, 288].map((turn) => (
        <path key={turn} transform={`rotate(${turn} 12 12)`} d="M12 10.6C9.3 8.7 8.7 5.6 9.9 3.4c.9-1.5 3.3-1.5 4.2 0 1.2 2.2.6 5.3-2.1 7.2Z" />
      ))}
      <circle cx="12" cy="12" r="1" className="fill-current stroke-none" />
    </svg>
  );
}
