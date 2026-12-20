import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { PortalMobileNav, type PortalMobileNavItem } from '../components/PortalMobileNav';
import { GuidelinesModal } from '../components/GuidelinesModal';

const items: PortalMobileNavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <span aria-hidden="true" />, to: '/dashboard', active: true },
  { key: 'patents', label: 'My Patents', icon: <span aria-hidden="true" />, to: '/my-patents' },
];

const RouteChanger: React.FC = () => {
  const navigate = useNavigate();
  return (
    <button data-testid="change-route" type="button" onClick={() => navigate('/my-patents')}>
      Change route
    </button>
  );
};

describe('PortalMobileNav', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('closes the Menu panel and returns focus to the trigger on route change', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <PortalMobileNav
            items={items}
            dateLabel="20 December 2026"
            signedIn
            onOpenGuidelines={() => {}}
            onSignOut={() => {}}
          />
          <RouteChanger />
          <Routes>
            <Route path="*" element={<div data-testid="page" />} />
          </Routes>
        </MemoryRouter>
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('.portal-mobile-menu-btn')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('#portal-mobile-menu')).toBeNull();

    await act(async () => {
      trigger.click();
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('#portal-mobile-menu')).not.toBeNull();

    const changer = container.querySelector<HTMLButtonElement>('[data-testid="change-route"]')!;
    await act(async () => {
      changer.click();
    });

    expect(container.querySelector('#portal-mobile-menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes the Menu panel on Escape and returns focus to the trigger', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <PortalMobileNav
            items={items}
            dateLabel="20 December 2026"
            signedIn
            onOpenGuidelines={() => {}}
            onSignOut={() => {}}
          />
        </MemoryRouter>
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('.portal-mobile-menu-btn')!;
    await act(async () => {
      trigger.click();
    });
    expect(container.querySelector('#portal-mobile-menu')).not.toBeNull();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });

    expect(container.querySelector('#portal-mobile-menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('GuidelinesModal accessibility', () => {
  let container: HTMLDivElement;
  let root: Root;
  let opener: HTMLButtonElement;

  beforeEach(() => {
    if (typeof globalThis.requestAnimationFrame !== 'function') {
      (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0);
    }
    opener = document.createElement('button');
    opener.textContent = 'Open guidelines';
    document.body.appendChild(opener);
    opener.focus();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    opener.remove();
  });

  it('exposes dialog semantics, traps Tab focus, closes on Escape and returns focus', async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<GuidelinesModal isOpen onClose={onClose} />);
    });

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('gm-dialog-title');
    expect(document.getElementById('gm-dialog-title')).not.toBeNull();

    const closeBtn = dialog.querySelector<HTMLButtonElement>('.gm-close-btn')!;
    const ackBtn = dialog.querySelector<HTMLButtonElement>('.gm-ack-btn')!;
    expect(document.activeElement).toBe(closeBtn);

    // Tab from the last focusable wraps to the first.
    ackBtn.focus();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from the first focusable wraps to the last.
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement).toBe(ackBtn);

    // Escape calls onClose.
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Closing the controlled dialog returns focus to the opener.
    await act(async () => {
      root.render(<GuidelinesModal isOpen={false} onClose={onClose} />);
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
