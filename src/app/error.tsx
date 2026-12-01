'use client';

import { Button } from '@/components/ui/button';

export default function Error() {
  return (
    <main className="page">
      <h1>載入失敗</h1>
      <p>請稍後再試。</p>
      <Button variant="primary" onClick={() => window.location.reload()}>
        重新載入
      </Button>
    </main>
  );
}
