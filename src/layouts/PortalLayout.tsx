/**
 * PortalLayout - Student-facing portal only.
 * Admin and super_admin routes continue to use RootLayout unchanged.
 */
import React, { useState } from "react";
import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import { isDemoMode } from "../lib/demo/mode";
import {
  LogOut,
  Settings,
  FolderKanban,
  PlusCircle,
  BookOpen,
  Home,
  ChevronRight,
} from "lucide-react";
import { INSTITUTION, COORDINATOR } from "../config/constants";
import { GuidelinesModal } from "../components/GuidelinesModal";
import { PortalMobileNav, type PortalMobileNavItem } from "../components/PortalMobileNav";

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
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const MujLogo: React.FC<{ className?: string; lazy?: boolean }> = ({ className, lazy = false }) => {
  const ok = useLogo("/assets/muj-logo.png");
  const classes = ["portal-logo-img", className].filter(Boolean).join(" ");
  if (ok) {
    return (
      <img
        src="/assets/muj-logo.png"
        alt="Manipal University Jaipur"
        className={classes}
        width={245}
        height={54}
        loading={lazy ? "lazy" : "eager"}
        decoding={lazy ? "async" : "auto"}
      />
    );
  }
  return (
    <div
      className={["portal-logo-placeholder", className].filter(Boolean).join(" ")}
      aria-label="Manipal University Jaipur"
    >
      MUJ
    </div>
  );
};

const EcellLogo: React.FC<{ className?: string; lazy?: boolean }> = ({ className, lazy = false }) => {
  const ok = useLogo("/assets/muj-ecell-logo.png");
  const classes = ["portal-logo-img", className].filter(Boolean).join(" ");
  if (ok) {
    return (
      <img
        src="/assets/muj-ecell-logo.png"
        alt="MUJ E-Cell"
        className={classes}
        width={288}
        height={285}
        loading={lazy ? "lazy" : "eager"}
        decoding={lazy ? "async" : "auto"}
      />
    );
  }
  return (
    <div
      className={["portal-logo-placeholder", className].filter(Boolean).join(" ")}
      aria-label="MUJ E-Cell"
    >
      E-CELL
    </div>
  );
};

/* --- Main layout --------------------------------------------------------- */

export const PortalLayout: React.FC = () => {
  const { currentUser, signOut, resetDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(false);
  const isDemo = isDemoMode();

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const isLogin = location.pathname === "/login";
  const isActive = (path: string) => location.pathname === path;
  const isHomeNavActive = isActive("/dashboard");
  const isMyPatentsNavActive =
    isActive("/my-patents") ||
    (location.pathname.startsWith("/applications") &&
      !location.pathname.includes("/new"));

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const mobileNavItems: PortalMobileNavItem[] = [
    {
      key: "home",
      label: "Home",
      icon: <Home size={16} aria-hidden="true" />,
      to: "/dashboard",
      active: isHomeNavActive,
    },
    {
      key: "my-patents",
      label: "My Patents",
      icon: <FolderKanban size={16} aria-hidden="true" />,
      to: "/my-patents",
      active: isMyPatentsNavActive,
    },
    {
      key: "submit",
      label: "Submit Patent",
      icon: <PlusCircle size={16} aria-hidden="true" />,
      to: "/applications/new",
      active: isActive("/applications/new"),
    },
    {
      key: "help",
      label: "Help",
      icon: <BookOpen size={16} aria-hidden="true" />,
      onClick: () => setIsGuidelinesOpen(true),
    },
  ];

  return (
    <div className={"portal" + (isLogin ? " portal--login" : "")}>
      {/* Header */}
      {!isLogin && (
        <header className="portal-header" role="banner">
          <div className="portal-header-inner">
            <Link
              to="/"
              className="portal-logo-group"
              aria-label="MUJ Patent Portal home"
              style={{ textDecoration: "none" }}
            >
              <MujLogo className="portal-header-logo" />
              <span className="portal-logo-divider" aria-hidden="true" />
              <EcellLogo className="portal-header-logo" />
            </Link>

            <div className="portal-user-chip">
              {currentUser ? (
                <>
                  <div className="portal-avatar" aria-hidden="true">
                    {initials(currentUser.full_name || "U")}
                  </div>
                  <div>
                    <div className="portal-user-name">{currentUser.full_name}</div>
                    <div className="portal-user-role">Student Applicant</div>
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
                <Link
                  to="/login"
                  className="btn btn-sm portal-signin-btn"
                >
                  Sign In <ChevronRight size={14} />
                </Link>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Sub-nav (desktop) */}
      {!isLogin && (
        <nav className="portal-subnav" aria-label="Portal navigation">
          <div className="portal-subnav-inner">
            <ul className="portal-subnav-links" role="list">
              <li>
                <Link
                  to="/dashboard"
                  className={"portal-subnav-link" + (isHomeNavActive ? " active" : "")}
                  aria-current={isHomeNavActive ? "page" : undefined}
                >
                  <Home size={14} aria-hidden="true" />
                  Home
                </Link>
              </li>
              <li>
                <Link
                  to="/my-patents"
                  className={"portal-subnav-link" + (isMyPatentsNavActive ? " active" : "")}
                  aria-current={isMyPatentsNavActive ? "page" : undefined}
                >
                  <FolderKanban size={14} aria-hidden="true" />
                  My Patents
                </Link>
              </li>
              <li>
                <Link
                  to="/applications/new"
                  className={"portal-subnav-link" + (isActive("/applications/new") ? " active" : "")}
                  aria-current={isActive("/applications/new") ? "page" : undefined}
                >
                  <PlusCircle size={14} aria-hidden="true" />
                  Submit Patent
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  className="portal-subnav-link"
                  onClick={() => setIsGuidelinesOpen(true)}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  Help
                </button>
              </li>
            </ul>
            <span className="portal-subnav-date">{todayLabel}</span>
          </div>
        </nav>
      )}

      {/* Mobile Menu bar + panel */}
      {!isLogin && (
        <PortalMobileNav
          items={mobileNavItems}
          dateLabel={todayLabel}
          signedIn={!!currentUser}
          onOpenGuidelines={() => setIsGuidelinesOpen(true)}
          onSignOut={handleSignOut}
        />
      )}

      {/* Main content */}
      <main
        className={"portal-main" + (isLogin ? " portal-main--login" : "")}
        id="main-content"
      >
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="portal-footer" role="contentinfo">
        <div className="portal-footer-inner">
          <EcellLogo className="portal-footer-logo" lazy />
          <p className="portal-footer-text" style={{ margin: 0 }}>
            &copy; {new Date().getFullYear()} {INSTITUTION.NAME}. All rights reserved.
            Developed by <strong>E-Cell MUJ</strong> in partnership with the{" "}
            {INSTITUTION.DEPARTMENTS.IPR_CELL}.
          </p>
          <p className="portal-footer-text" style={{ margin: 0 }}>
            Patent enquiries:{" "}
            <a href={"mailto:" + COORDINATOR.EMAIL} className="portal-footer-email">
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

      <GuidelinesModal
        isOpen={isGuidelinesOpen}
        onClose={() => setIsGuidelinesOpen(false)}
      />
    </div>
  );
};

export default PortalLayout;
