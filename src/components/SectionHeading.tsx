import type { LucideIcon } from 'lucide-react';

export default function SectionHeading({
  content,
  icon: Icon,
  warm = false,
}: {
  content: { eyebrow: string; title: string; description: string };
  icon: LucideIcon;
  warm?: boolean;
}) {
  return (
    <div className="section-heading">
      <p className={`section-heading__eyebrow${warm ? ' section-heading__eyebrow--warm' : ''}`}>
        <Icon size={18} aria-hidden="true" />
        {content.eyebrow}
      </p>
      <h2 className="section-heading__title">{content.title}</h2>
      <p className="section-heading__description">{content.description}</p>
    </div>
  );
}
