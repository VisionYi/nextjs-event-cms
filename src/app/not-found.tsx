import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="page">
      <h1>找不到這個頁面</h1>
      <Link href="/">返回活動首頁</Link>
    </main>
  );
}
