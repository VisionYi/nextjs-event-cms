import type { ReactNode } from 'react';

export default function PhotoAddCard({ label, icon, detail, disabled, onClick, onFiles }: {
  label: string;
  icon: ReactNode;
  detail?: string;
  disabled: boolean;
  onClick: () => void;
  onFiles?: (files: File[]) => void;
}) {
  return <button type="button" className="photo-card photo-card--add" aria-label={label} disabled={disabled} onClick={onClick}
    onDragOver={onFiles ? (event) => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault();
    } : undefined}
    onDrop={onFiles ? (event) => {
      event.preventDefault();
      if (!disabled && event.dataTransfer.files.length) onFiles(Array.from(event.dataTransfer.files));
    } : undefined}>
    <span className="photo-card__add-content">
      {icon}
      <span>{label}</span>
      {detail && <small>{detail}</small>}
    </span>
  </button>;
}
