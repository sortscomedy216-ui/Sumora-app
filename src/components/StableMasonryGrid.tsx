import React, { useState, useEffect } from 'react';
import { Pin } from '../types';

interface StableMasonryGridProps {
  items: Pin[];
  renderItem: (pin: Pin, index: number) => React.ReactNode;
}

export default function StableMasonryGrid({ items, renderItem }: StableMasonryGridProps) {
  const [cols, setCols] = useState(2);

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      if (w >= 768) {
        setCols(4); // Match md breakpoint
      } else if (w >= 640) {
        setCols(3); // Match sm breakpoint
      } else {
        setCols(2); // Mobile default
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Partition items into static columns
  const columnsData = Array.from({ length: cols }, (_, colIdx) =>
    items.filter((_, itemIdx) => itemIdx % cols === colIdx)
  );

  return (
    <div
      className="grid gap-4 items-start w-full"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
      }}
    >
      {columnsData.map((colItems, colIdx) => (
        <div key={colIdx} className="flex flex-col gap-4">
          {colItems.map((item, localIdx) => {
            // Recalculate original absolute index in the source array
            const absoluteIdx = items.indexOf(item);
            return (
              <React.Fragment key={item.id || (absoluteIdx >= 0 ? absoluteIdx : localIdx)}>
                {renderItem(item, absoluteIdx)}
              </React.Fragment>
            );
          })}
        </div>
      ))}
    </div>
  );
}
