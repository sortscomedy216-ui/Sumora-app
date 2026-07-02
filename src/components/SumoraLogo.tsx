import React from 'react';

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
      <svg 
        xmlns="http://www.w3.org/2000/svg" 
        viewBox="0 0 512 512"
        className="w-full h-full object-contain select-none filter drop-shadow-2xl"
        style={{ pointerEvents: 'none', overflow: 'visible' }}
      >
        {/* Background */}
        <rect
            x="32"
            y="32"
            width="448"
            height="448"
            rx="92"
            fill="#FF1010"/>

        {/* Outer Purple Circle */}
        <circle
            cx="256"
            cy="256"
            r="194"
            fill="#7A4CFF"/>

        {/* Inner Purple Circle */}
        <circle
            cx="256"
            cy="256"
            r="178"
            fill="#BC92FF"/>

        {/* White Circle */}
        <circle
            cx="256"
            cy="256"
            r="151"
            fill="#FFFFFF"/>

        {/* S Shape */}
        <g transform="translate(-12,-16) scale(1.08)">
            <path
                fill="#E63C93"
                d="
                M322 150
                C303 134 277 127 248 127
                C200 127 168 155 168 196
                C168 232 193 252 248 264
                C294 274 311 284 311 305
                C311 329 288 346 252 346
                C224 346 199 335 179 316
                L160 337
                C183 361 215 374 252 374
                C312 374 346 344 346 300
                C346 258 319 235 258 221
                C217 212 202 202 202 184
                C202 163 223 153 252 153
                C275 153 294 160 311 173
                Z"/>
        </g>
      </svg>
    </div>
  );
}

