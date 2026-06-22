import React from 'react';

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
      <svg 
        viewBox="0 0 512 512" 
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full object-contain p-1.5 select-none"
        style={{ pointerEvents: 'none' }}
      >
        {/* Red Squircle */}
        <rect
          x="16"
          y="16"
          width="480"
          height="480"
          rx="120"
          fill="#FF0303"
        />

        {/* Purple Ring */}
        <circle cx="256" cy="256" r="184" fill="#8B5CF6"/>

        {/* Light Purple Ring */}
        <circle cx="256" cy="256" r="166" fill="#B37DFF"/>

        {/* White Center */}
        <circle cx="256" cy="256" r="136" fill="#FFFFFF"/>

        {/* S : Scale 0.65, slightly higher */}
        <g transform="translate(89 62) scale(0.65)">
          <path
            fill="#E63E98"
            d="M256 122
               C185 122 146 158 146 216
               C146 266 181 294 239 305
               L284 314
               C321 321 339 337 339 363
               C339 393 314 412 272 412
               C229 412 200 391 195 355

               C194 341 183 332 169 332
               C153 332 142 343 142 359

               C142 429 198 468 272 468
               C352 468 396 425 396 359
               C396 300 359 270 294 257
               L248 248

               C213 241 196 227 196 206
               C196 177 219 160 256 160
               C295 160 317 177 322 207

               C324 222 336 232 351 232
               C367 232 378 221 378 205

               C378 147 332 122 256 122
               Z"
          />
        </g>
      </svg>
    </div>
  );
}

