'use client';

import type { ReactNode } from 'react';
import { DragDropProvider } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { move } from '@dnd-kit/helpers';
import { GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';

function SortableItem({ id, index, disabled, card }: {
  id: string;
  index: number;
  disabled: boolean;
  card: (handle: ReactNode) => ReactNode;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id, index, disabled });

  return <li ref={ref} data-dragging={isDragging || undefined}>
    {card(<Button ref={handleRef} type="button" variant="ghost" size="icon" className="photo-card__drag" disabled={disabled}
      aria-label="拖曳排序" title="拖曳排序"><GripVertical size={16} aria-hidden="true" /></Button>)}
  </li>;
}

export default function SortablePhotoGrid<T>({ items, identify, label, className, sortable, busy = false, card, trailingItem, onSort }: {
  items: T[];
  identify: (item: T) => string;
  label: string;
  className: string;
  sortable: boolean;
  busy?: boolean;
  card: (item: T, index: number, handle?: ReactNode) => ReactNode;
  trailingItem?: ReactNode;
  onSort: (ids: string[]) => void;
}) {
  const ids = items.map(identify);
  const list = <ul aria-label={label} className={className}>
    {items.map((item, index) => sortable
      ? <SortableItem key={ids[index]} id={ids[index]} index={index} disabled={busy} card={(handle) => card(item, index, handle)} />
      : <li key={ids[index]}>{card(item, index)}</li>)}
    {trailingItem && <li>{trailingItem}</li>}
  </ul>;

  if (!sortable) return list;

  return <DragDropProvider onDragEnd={(event) => {
    if (!event.canceled && !busy) {
      const ordered = move(ids, event);

      if (ordered.some((key, index) => key !== ids[index])) onSort(ordered);
    }
  }}>{list}</DragDropProvider>;
}
