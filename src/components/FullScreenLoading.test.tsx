// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import FullScreenLoading from './FullScreenLoading';

afterEach(() => { cleanup(); document.body.style.overflow = ''; document.documentElement.style.overflow = ''; });

describe('full-screen data loading', () => {
  it('announces loading, locks scrolling and releases when inactive', () => {
    document.body.style.overflow = 'auto';
    const view = render(<FullScreenLoading label="載入活動中…" />);

    expect(screen.getByRole('status').textContent).toContain('載入活動中…');
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    view.rerender(<FullScreenLoading active={false} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
  });
  it('keeps scrolling locked until every active boundary finishes', () => {
    const one = render(<FullScreenLoading />);
    const two = render(<FullScreenLoading />);

    one.unmount();
    expect(document.body.style.overflow).toBe('hidden');
    two.unmount();
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overflow).toBe('');
  });
  it('restores focus after the overlay is removed', () => {
    const button = document.createElement('button');

    document.body.append(button);
    button.focus();
    const view = render(<FullScreenLoading />);

    expect(document.activeElement).toBe(screen.getByRole('status'));
    view.unmount();
    expect(document.activeElement).toBe(button);
    button.remove();
  });
});
