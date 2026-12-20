import React, { useState } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { isDemoMode } from '../lib/demo/mode';
import {
  LogOut,
  Settings,
  ChevronRight,
  Shield,
  LayoutDashboard,
  ClipboardList,
  BookOpen,
} from 'lucide-react';
import { INSTITUTION, COORDINATOR } from '../config/constants';
import { GuidelinesModal } from '../components/GuidelinesModal';
import { PortalMobileNav, type PortalMobileNavItem } from '../components/PortalMobileNav';

/* --- Logo helpers -------------------------------------------------------- */

function useLogo(src: string): boolean {
  const [ok, setOk] = React.useState(false);
  React.useEffect(() => {
    const img = new Image();
    img.onload = () => setOk(true);
    img.onerror = () => setOk(false);
    img.src = src;
  }, [src]);
  return ok;
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

const MujLogo: React.FC<{ className?: string; lazy?: boolean }> = ({ className, lazy = false }) => {
  const ok = useLogo('/assets/muj-logo-transparent.png');
  const classes = ['portal-logo-img', className].filter(Boolean).join(' ');
  if (ok) {
    return (
      <img
        src="/assets/muj-logo-transparent.png"
        alt="Manipal University Jaipur"
        className={classes}
        width={537}
        height={157}
        loading={lazy ? 'lazy' : 'eager'}
        decoding={lazy ? 'async' : 'auto'}
      />
    );
  }
  return (
    <div
      className={['portal-logo-placeholder', className].filter(Boolean).join(' ')}
      aria-label="Manipal University Jaipur"
    >
      MUJ
    </div>
  );
};

const EcellLogo: React.FC<{ className?: string; lazy?: boolean }> = ({ className, lazy = false }) => {
  const ok = useLogo('/assets/muj-ecell-logo.png');
  const classes = ['portal-logo-img', className].filter(Boolean).join(' ');
  if (ok) {
    return (
      <img
        src="/assets/muj-ecell-logo.png"
        alt="MUJ E-Cell"
        className={classes}
        width={288}
        height={285}
        loading={lazy ? 'lazy' : 'eager'}
        decoding={lazy ? 'async' : 'auto'}
      />
    );
  }
  return (
    <div
      className={['portal-logo-placeholder', className].filter(Boolean).join(' ')}
      aria-label="MUJ E-Cell"
    >
      E-CELL
    </div>
  );
};

/* --- Admin / Super Admin layout ------------------------------------------ */

export const RootLayout: React.FC = () => {
  const { currentUser, signOut, resetDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);
  const isDemo = isDemoMode();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const roleLabel =
    currentUser?.role === 'super_admin'
      ? 'Super Administrator'
      : currentUser?.role === 'admin'
        ? 'Administrator'
        : 'Student Applicant';

  const mobileNavItems: PortalMobileNavItem[] = [];
  if (currentUser?.role === 'admin') {
    mobileNavItems.push(
      {
        key: 'registry',
        label: 'Registry',
        icon: <LayoutDashboard size={16} aria-hidden="true" />,
        to: '/admin/dashboard',
        active: location.pathname === '/admin/dashboard',
      },
      {
        key: 'docket',
        label: 'Examination Docket',
        icon: <ClipboardList size={16} aria-hidden="true" />,
        to: '/admin/docket',
        active:
          location.pathname === '/admin/docket' ||
          location.pathname.startsWith('/admin/applications/'),
      }
    );
  }
  if (currentUser?.role === 'super_admin') {
    mobileNavItems.push({
      key: 'governance',
      label: 'Portal Governance',
      icon: <Shield size={16} aria-hidden="true" />,
      to: '/superadmin/dashboard',
      active: location.pathname.startsWith('/superadmin'),
    });
  }
  mobileNavItems.push({
    key: 'help',
    label: 'Help',
    icon: <BookOpen size={16} aria-hidden="true" />,
    onClick: () => setIsGuidelinesOpen(true),
  });

  return (
    <div className="portal portal-admin">
      {/* Header */}
      <header className="portal-header" role="banner">
        <div className="portal-header-inner">
          <Link
            to="/"
            className="portal-logo-group"
            aria-label="MUJ Patent Portal home"
            style={{ textDecoration: 'none' }}
          >
            <MujLogo className="portal-header-logo" />
            <span className="portal-logo-divider" aria-hidden="true" />
            <EcellLogo className="portal-header-logo" />
          </Link>

          <div className="portal-user-chip">
            {currentUser ? (
              <>
                <div className="portal-avatar" aria-hidden="true">
                  {initials(currentUser.full_name || 'U')}
                </div>
                <div>
                  <div className="portal-user-name">{currentUser.full_name}</div>
                  <div className="portal-user-role">{roleLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsGuidelinesOpen(true)}
                  aria-label="IPR guidelines and help"
                  title="IPR & Patent Filing Rules"
                  className="portal-user-settings-btn"
                >
                  <Settings size={18} />
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="btn btn-outline btn-sm portal-user-signout-btn"
                  title="Sign out"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <Link to="/login" className="btn btn-sm portal-signin-btn">
                Sign In <ChevronRight size={14} />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Sub-nav (desktop) */}
      <nav className="portal-subnav" aria-label="Portal navigation">
        <div className="portal-subnav-inner">
          <ul className="portal-subnav-links" role="list">
            {currentUser?.role === 'admin' && (
              <>
                <li>
                  <Link
                    to="/admin/dashboard"
                    className={
                      'portal-subnav-link' +
                      (location.pathname === '/admin/dashboard' ? ' active' : '')
                    }
                    aria-current={location.pathname === '/admin/dashboard' ? 'page' : undefined}
                  >
                    <LayoutDashboard size={14} aria-hidden="true" />
                    Registry
                  </Link>
                </li>

                <li>
                  <Link
                    to="/admin/docket"
                    className={
                      'portal-subnav-link' +
                      (location.pathname === '/admin/docket' ||
                      location.pathname.startsWith('/admin/applications/')
                        ? ' active'
                        : '')
                    }
                    aria-current={
                      location.pathname === '/admin/docket' ||
                      location.pathname.startsWith('/admin/applications/')
                        ? 'page'
                        : undefined
                    }
                  >
                    <ClipboardList size={14} aria-hidden="true" />
                    Examination Docket
                  </Link>
                </li>
              </>
            )}

            {currentUser?.role === 'super_admin' && (
              <li>
                <Link
                  to="/superadmin/dashboard"
                  className={
                    'portal-subnav-link' +
                    (location.pathname.startsWith('/superadmin') ? ' active' : '')
                  }
                  aria-current={
                    location.pathname.startsWith('/superadmin') ? 'page' : undefined
                  }
                >
                  <Shield size={14} aria-hidden="true" />
                  Portal Governance
                </Link>
              </li>
            )}
          </ul>
          <span className="portal-subnav-date">{todayLabel}</span>
        </div>
      </nav>

      {/* Mobile Menu bar + panel */}
      <PortalMobileNav
        items={mobileNavItems}
        dateLabel={todayLabel}
        signedIn={!!currentUser}
        onOpenGuidelines={() => setIsGuidelinesOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Main content */}
      <main className="portal-main" id="main-content">
        <Outlet />
      </main>

      {/* Statutory Guidelines Modal */}
      <GuidelinesModal
        isOpen={isGuidelinesOpen}
        onClose={() => setIsGuidelinesOpen(false)}
      />

      {/* Footer */}
      <footer className="portal-footer" role="contentinfo">
        <div className="portal-footer-inner">
          <EcellLogo className="portal-footer-logo" lazy />
          <p className="portal-footer-text" style={{ margin: 0 }}>
            &copy; {new Date().getFullYear()} {INSTITUTION.NAME}. All rights reserved.
            Developed by <strong>E-Cell MUJ</strong> in partnership with the{' '}
            <strong>{INSTITUTION.DEPARTMENTS.IPR_CELL}</strong>.
          </p>
          <p className="portal-footer-text" style={{ margin: 0 }}>
            Patent enquiries:{' '}
            <a href={`mailto:${COORDINATOR.EMAIL}`} className="portal-footer-email">
              {COORDINATOR.EMAIL}
            </a>
          </p>
          {isDemo && (
            <div className="portal-footer-demo">
              <p className="portal-footer-text portal-footer-demo-text">
                Demo mode: sample data
              </p>
              <button
                type="button"
                onClick={() => resetDemo()}
                className="btn btn-outline btn-sm portal-footer-demo-btn"
              >
                Reset demo data
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};

export default RootLayout;
