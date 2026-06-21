import React from 'react';
import { motion } from 'motion/react';
import { MoreHorizontal } from 'lucide-react';
import { Pin } from '../types';
import CachedImage from './CachedImage';

interface PinCardProps {
  pin: Pin;
  onSelect: (pin: Pin) => void;
  isSavedGlobally: boolean;
  onToggleSave: (pinId: string, event?: any) => void;
  isLikedGlobally?: boolean;
  onToggleLike?: (pinId: string, event?: any) => void;
}

export default function PinCard({
  pin,
  onSelect
}: PinCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="break-inside-avoid mb-4 group cursor-pointer"
      onClick={() => onSelect(pin)}
    >
      {/* Visual Image container with Natural Aspect Ratio (Uncropped) */}
      <div className="relative rounded-2xl overflow-hidden select-none">
        <CachedImage
          src={pin.imageUrl}
          alt={pin.title}
          id={pin.id}
          aspectRatioClassName={pin.aspectRatio || 'aspect-[3/4]'}
          className="group-hover:scale-102 transition-transform duration-700 ease-out"
        />
      </div>

      {/* Pin Action Row: ONLY the 3-dot options button below the photo */}
      <div id={`pin-card-actions-${pin.id}`} className="flex justify-between items-center px-1.5 py-1">
        <span className="text-[11px] font-sans font-medium text-zinc-400 truncate max-w-[80%]">
          {pin.title}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect(pin);
          }}
          title="More details"
          className="p-1.5 text-zinc-500 hover:text-white hover:bg-zinc-900/50 rounded-full transition-colors cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}
