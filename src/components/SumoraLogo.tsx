import React from 'react';
import { LOGO_BASE64 } from '../logo_base64';

interface SumoraLogoProps {
  className?: string;
  id?: string;
}

export default function SumoraLogo({ className = "w-24 h-24", id }: SumoraLogoProps) {
  return (
    <div 
      id={id} 
      className={`${className} overflow-hidden rounded-full flex items-center justify-center bg-zinc-950 transition-all duration-300 select-none shadow-md border border-zinc-900/50 hover:brightness-110 active:scale-95`}
    >
      <img
        src={LOGO_BASE64}
        alt="Sumora Premium Logo"
        onError={(e) => {
          console.error("Sumora Logo failed to load even from base64 data URL");
        }}
        className="w-full h-full object-contain p-1.5 select-none"
        style={{ pointerEvents: 'none' }}
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
