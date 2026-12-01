import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="page status-page">
      <h1>找不到這個頁面</h1>
      <p>網址可能有誤，或活動尚未公開。</p>
      <Link href="/">返回活動首頁</Link>
    </main>
  );
}
