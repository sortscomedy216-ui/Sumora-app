import React from 'react';
import logoImg from '../assets/logo.svg';

interface SumoraLogoProps {
  className?: string;
  id?: string;
}

export default function SumoraLogo({ className = "w-18 h-18", id }: SumoraLogoProps) {
  return (
    <div 
      id={id} 
      className={`${className} inline-flex items-center justify-center transition-all duration-300 select-none hover:scale-105 active:scale-95 shrink-0`}
    >
      <img
        src={logoImg}
        alt="Sumora"
        className="w-full h-full object-contain filter drop-shadow-md select-none rounded-2xl"
        draggable={false}
      />
    </div>
  );
}
