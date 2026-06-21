import React from 'react';

interface SumoraLogoProps {
  className?: string;
  id?: string;
}

export default function SumoraLogo({ className = "w-24 h-24", id }: SumoraLogoProps) {
  return (
    <svg
      id={id}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} transition-transform duration-300`}
    >
      {/* Outer rounded squircle in premium bright red */}
      <rect width="512" height="512" rx="135" fill="#FF0000" />
      
      {/* Royal purple concentric background circle */}
      <circle cx="256" cy="256" r="184" fill="#8B5CF6" />
      
      {/* Soft indigo/purple highlight ring */}
      <circle cx="256" cy="256" r="166" fill="#A78BFA" />
      
      {/* Inner pristine white background circle */}
      <circle cx="256" cy="256" r="136" fill="#FFFFFF" />
      
      {/* Highly stylized, smooth hot-pink 'S' curve */}
      <path
        d="M312 212c0-29-25-47-56-47s-56 18-56 47c0 36 38 39 74 47c32 7 38 22 38 46c0 29-25 47-56 47s-56-18-56-47"
        stroke="#EC4899"
        strokeWidth="45"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
