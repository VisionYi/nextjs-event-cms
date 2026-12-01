import { Textarea } from '@/components/ui/textarea';

export default function ArticleEditor({ value, disabled, onChange }: {
  value: string;
  disabled: boolean;
  onChange: (html: string) => void;
}) {
  return (
    <label className="grid gap-2">
      文章內文
      <Textarea value={value} onChange={(event) => onChange(event.target.value)}
        disabled={disabled} rows={10} aria-describedby="article-format" />
      <small id="article-format">可用純文字或 HTML 段落。公開前由伺服器清理 HTML。</small>
    </label>
  );
}
