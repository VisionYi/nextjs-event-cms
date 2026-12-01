import type { LucideIcon } from 'lucide-react';

export default function SectionTitle({
  title,
  icon: Icon,
  count,
}: {
  title: string;
  icon: LucideIcon;
  count?: string;
}) {
  return (
    <div className="detail-section-title">
      <Icon size={24} aria-hidden="true" />
      <h2>{title}</h2>
      {count && <span className="detail-section-title__count">{count}</span>}
    </div>
  );
}
