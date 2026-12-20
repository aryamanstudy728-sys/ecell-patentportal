import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Menu, Settings, X } from 'lucide-react';

export interface PortalMobileNavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  to?: string;
  onClick?: () => void;
  active?: boolean;
}

interface PortalMobileNavProps {
  items: PortalMobileNavItem[];
  dateLabel: string;
  signedIn: boolean;
  onOpenGuidelines: () => void;
  onSignOut: () => void;
}

export const PortalMobileNav: React.FC<PortalMobileNavProps> = ({
  items,
  dateLabel,
  signedIn,
  onOpenGuidelines,
  onSignOut,
}) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const locationKey = location.pathname + location.search;
  const previousLocationKey = useRef(locationKey);

  // Close the panel and return focus to the Menu button on route change.
  useEffect(() => {
    if (previousLocationKey.current === locationKey) return;
    previousLocationKey.current = locationKey;
    if (open) {
      setOpen(false);
      triggerRef.current?.focus();
    }
  }, [locationKey, open]);

  // Focus trap, initial focus and Escape handling while the panel is open.
  useEffect(() => {
    if (!open) return;
    const wrapper = wrapperRef.current;
    const panel = panelRef.current;
    if (!wrapper || !panel) return;

    const getFocusable = () =>
      Array.from(wrapper.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter(
        (el) => el.getAttribute('aria-hidden') !== 'true' && el.tabIndex !== -1
      );

    const firstPanelItem = panel.querySelector<HTMLElement>('a[href], button:not([disabled])');
    try {
      firstPanelItem?.focus({ preventScroll: true });
    } catch {
      firstPanelItem?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = getFocusable();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (active === first || !active || !wrapper.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !active || !wrapper.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const handleGuidelines = () => {
    setOpen(false);
    triggerRef.current?.focus();
    onOpenGuidelines();
  };

  const handleSignOut = () => {
    setOpen(false);
    onSignOut();
  };

  return (
    <div className="portal-mobile-nav" ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className="portal-mobile-menu-btn"
        aria-expanded={open}
        aria-controls="portal-mobile-menu"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        <span>{open ? 'Close' : 'Menu'}</span>
      </button>

      {open && (
        <div id="portal-mobile-menu" className="portal-mobile-menu-panel" ref={panelRef}>
          <nav aria-label="Mobile portal navigation">
            <ul className="portal-mobile-menu-list" role="list">
              {items.map((item) => (
                <li key={item.key}>
                  {item.to ? (
                    <Link
                      to={item.to}
                      className={
                        'portal-mobile-menu-row' + (item.active ? ' is-active' : '')
                      }
                      aria-current={item.active ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={
                        'portal-mobile-menu-row' + (item.active ? ' is-active' : '')
                      }
                      onClick={() => {
                        setOpen(false);
                        item.onClick?.();
                      }}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="portal-mobile-menu-date">{dateLabel}</div>

          {signedIn ? (
            <>
              <button
                type="button"
                className="portal-mobile-menu-row portal-mobile-menu-settings"
                onClick={handleGuidelines}
              >
                <Settings size={16} aria-hidden="true" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                className="portal-mobile-menu-row portal-mobile-menu-signout"
                onClick={handleSignOut}
              >
                <LogOut size={16} aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <Link to="/login" className="portal-mobile-menu-row" onClick={() => setOpen(false)}>
              <span>Sign In</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
};

export default PortalMobileNav;
