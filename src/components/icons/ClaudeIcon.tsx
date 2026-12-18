import React from 'react';

/** Claude's spark mark (12 tapered rays) in Claude orange, sized like a lucide icon */
const RAYS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
const LENGTHS = [10.5, 8.5, 10, 9, 10.5, 8, 10, 9.5, 10.5, 8.5, 9.5, 9];

export const ClaudeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="#D97757">
    {RAYS.map((deg, i) => (
      <path key={deg} transform={`rotate(${deg} 12 12)`} d={`M10.7 12 L11.35 ${12 - LENGTHS[i]} Q12 ${11.2 - LENGTHS[i]} 12.65 ${12 - LENGTHS[i]} L13.3 12 Z`} />
    ))}
    <circle cx="12" cy="12" r="2" />
  </svg>
);

export default ClaudeIcon;
