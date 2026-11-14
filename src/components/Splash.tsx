import { useEffect } from 'react';
import logoImg from '../assets/logo.svg';

interface SplashProps {
  onComplete: () => void;
}

export default function Splash({ onComplete }: SplashProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 1500);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div 
      id="sumora-splash-screen" 
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none bg-black text-white"
    >
      {/* Ambient soft purple glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />

      {/* Main Brand Container */}
      <div className="text-center flex flex-col items-center justify-center z-10 px-6 space-y-4">
        <div className="w-24 h-24 rounded-3xl overflow-hidden shadow-2xl shadow-purple-900/40 p-1 bg-zinc-950 border border-zinc-800">
          <img src={logoImg} alt="Sumora" className="w-full h-full object-contain rounded-2xl" />
        </div>
        <h1 className="text-4xl md:text-5xl font-black tracking-tight text-white font-sans select-none">
          Sumora
        </h1>
        <p className="text-zinc-500 text-xs font-medium tracking-widest uppercase">
          vedoworld
        </p>
      </div>
    </div>
  );
}
