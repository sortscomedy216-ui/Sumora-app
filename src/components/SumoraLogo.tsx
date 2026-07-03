import React from 'react';
import logoUrl from '/logo.png?url';

interface SumoraLogoProps {
  className?: string;
  id?: string;
}

export default function SumoraLogo({ className = "w-24 h-24", id }: SumoraLogoProps) {
  return (
    <div 
      id={id} 
      className={`${className} flex items-center justify-center transition-all duration-300 select-none hover:brightness-115 hover:scale-105 active:scale-95`}
    >
      <img 
        src={logoUrl} 
        alt="Sumora Logo" 
        className="w-full h-full object-contain select-none filter drop-shadow-2xl"
        style={{ pointerEvents: 'none' }}
      />
    </div>
  );
}
