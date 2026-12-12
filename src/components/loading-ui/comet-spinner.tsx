import React from 'react';

export function CometSpinner({ className = "size-12" }: { className?: string }) {
  return (
    <div className={`relative animate-spin rounded-full ${className}`}>
      {/* Subtle warm track */}
      <div className="absolute inset-0 rounded-full border-b-2 border-l-2 border-[#0B70B8]/25"></div>
      {/* Bauhaus cerulean & coral comet arc */}
      <div className="absolute inset-0 rounded-full border-t-2 border-r-2 border-[#E85A28]"></div>
    </div>
  );
}
