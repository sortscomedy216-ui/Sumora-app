import React from 'react';
import logoImg from '../logo_drive.png';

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
        src={logoImg}
        alt="Sumora Premium Logo"
        onError={(e) => {
          // If image load fails, fallback to simplified SVG
          (e.target as HTMLElement).style.display = 'none';
        }}
        className="w-full h-full object-cover select-none"
        style={{ pointerEvents: 'none' }}
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
