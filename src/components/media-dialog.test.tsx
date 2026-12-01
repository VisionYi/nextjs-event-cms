// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VideoPlayer from './VideoPlayer';
import { ErrorDialogProvider, useReportError } from './ErrorDialog';

const image = { src: '/image.jpg', alt: '封面', width: 100, height: 100 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Trigger() {
  const report = useReportError();

  return <button onClick={() => report('測試錯誤')}>觸發</button>;
}

describe('影片與對話框', () => {
  it('點擊才掛載影片，關閉後卸載並還原焦點', async () => {
    const user = userEvent.setup();

    render(<VideoPlayer title="示範影片" youtubeId="12345678901" cover={image} />);
    const trigger = screen.getByRole('button', { name: '播放示範影片' });

    expect(screen.queryByTitle('示範影片')).toBeNull();
    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByTitle('示範影片').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/12345678901?autoplay=1&playsinline=1');
    await user.keyboard('{Escape}');
    expect(screen.queryByTitle('示範影片')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it('Dialog 可由鍵盤關閉並回復焦點', async () => {
    const user = userEvent.setup();

    render(
      <ErrorDialogProvider>
        <Trigger />
      </ErrorDialogProvider>,
    );
    const trigger = screen.getByRole('button', { name: '觸發' });

    await user.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('測試錯誤')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

it('失敗圖片更換來源後會重試顯示', async () => {
  const { default: ActivityImage } = await import('./ActivityImage');
  const { rerender } = render(<ActivityImage image={image} />);

  fireEvent.error(screen.getByRole('img', { name: '封面' }));
  expect(screen.getByText('圖片無法載入')).toBeTruthy();
  rerender(<ActivityImage image={{ ...image, src: '/new.jpg' }} />);
  expect(screen.queryByText('圖片無法載入')).toBeNull();
  expect(screen.getByRole('img', { name: '封面' }).getAttribute('src')).toMatch(/\/new\.jpg$/);
});
