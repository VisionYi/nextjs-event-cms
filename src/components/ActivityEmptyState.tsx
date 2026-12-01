import { Button } from '@/components/ui/button';

export default function ActivityEmptyState({ onClear }: { onClear?: () => void }) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
      <h3>{onClear ? '還沒有符合的活動' : '目前沒有活動'}</h3>
      {onClear && (
        <>
          <p>換個關鍵字，或清除篩選看看。</p>
          <Button type="button" variant="outline" onClick={onClear}>清除篩選</Button>
        </>
      )}
    </div>
  );
}
