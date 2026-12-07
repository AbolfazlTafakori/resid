'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import * as React from 'react';
import { cn } from '@/lib/format';

export function VirtualListContainer<T>({
  items,
  estimateSize = 56,
  maxHeightClass = 'max-h-[620px]',
  renderItem,
  getKey,
  className,
}: {
  items: T[];
  estimateSize?: number;
  maxHeightClass?: string;
  renderItem: (item: T, index: number) => React.ReactNode;
  getKey: (item: T, index: number) => string;
  className?: string;
}) {
  const parentRef = React.useRef<HTMLDivElement>(null);
  const shouldVirtualize = items.length > 100;

  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? items.length : 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimateSize,
    overscan: 8,
  });

  if (!shouldVirtualize) {
    return (
      <div className={className}>
        {items.map((item, idx) => (
          <React.Fragment key={getKey(item, idx)}>{renderItem(item, idx)}</React.Fragment>
        ))}
      </div>
    );
  }

  return (
    <div ref={parentRef} className={cn('overflow-y-auto', maxHeightClass, className)}>
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((vRow) => {
          const item = items[vRow.index];
          if (!item) return null;
          return (
            <div
              key={getKey(item, vRow.index)}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${vRow.start}px)`,
              }}
            >
              {renderItem(item, vRow.index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
