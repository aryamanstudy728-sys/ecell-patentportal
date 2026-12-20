import React, { useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import {
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  User,
  Building,
  Phone,
  Hash,
  Lock,
  X,
} from 'lucide-react';
import { COORDINATOR } from '../config/constants';
import { isDemoMode } from '../lib/demo/mode';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/demo/seed';
import { isSupabaseConfigured } from '../lib/supabase';
import { useDialogA11y } from '../hooks/useDialogA11y';
import mujLogo from '../assets/muj-logo.png';

type LoginStep = 'role-select' | 'auth-form';

const DOMAIN = 'muj.manipal.edu';
const fullEmail = (u: string) => { const v = u.trim(); return v.includes('@') ? v : `${v}@${DOMAIN}`; };

export const LoginPage: React.FC = () => {
  const { signInWithEmail, registerUniversityAccount, currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isDemo = isDemoMode();
  const isSupabase = isSupabaseConfigured();

  const [step, setStep] = useState<LoginStep>('role-select');
  const [role, setRole] = useState<'student' | 'admin' | null>(null);
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [showPwd, setShowPwd] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [regUser, setRegUser] = useState('');
  const [regName, setRegName] = useState('');
  const [regDept, setRegDept] = useState('');
  const [regNo, setRegNo] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPwd, setRegPwd] = useState('');
  const [regPwd2, setRegPwd2] = useState('');

  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForgot, setShowForgot] = useState(false);

  const forgotDialogRef = useRef<HTMLDivElement | null>(null);
  const forgotCloseRef = useRef<HTMLButtonElement | null>(null);
  useDialogA11y({
    open: showForgot,
    onClose: () => setShowForgot(false),
    dialogRef: forgotDialogRef,
    initialFocusRef: forgotCloseRef,
  });

  React.useEffect(() => {
    if (currentUser) {
      const from = (location.state as any)?.from?.pathname;
      const dest = from && from !== '/' && from !== '/login' && from !== '/auth/login'
        ? from
        : currentUser.role === 'super_admin' ? '/superadmin/dashboard'
        : currentUser.role === 'admin' ? '/admin/dashboard' : '/dashboard';
      navigate(dest, { replace: true });
    }
  }, [currentUser, navigate, location]);

  // When demo mode is off and Supabase isn't configured, the backend cannot be reached.
  if (!isDemo && !isSupabase) {
    return (
      <div className="login-page login-page--plain">
        <div className="login-card-wrap">
          <div className="login-card">
            <div className="login-accent" />
            <p className="login-welcome">BACKEND NOT CONFIGURED</p>
            <p className="login-portal-label" style={{ marginBottom: 16 }}>E-Cell Patent Portal</p>
            <p className="login-subtext" style={{ marginBottom: 24 }}>
              Supabase credentials are not set and demo mode is off. Set VITE_SUPABASE_URL and
              VITE_SUPABASE_ANON_KEY, or enable demo mode by setting VITE_DEMO_MODE=true.
            </p>
            <button type="button" onClick={() => {}} disabled className="login-orange-btn login-orange-btn--full">
              Backend not configured
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pick = (r: 'student' | 'admin') => { setRole(r); setStep('auth-form'); setErr(null); setOk(null); if (r === 'admin') setTab('signin'); };
  const back = () => { setStep('role-select'); setRole(null); setErr(null); setOk(null); setTab('signin'); };

  const onSignIn = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setOk(null);
    if (!username.trim()) { setErr('Please enter your username.'); return; }
    const email = fullEmail(username);
    setBusy(true);
    const r = await signInWithEmail(email, password);
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setOk('Identity verified. Redirecting…');
    // In demo mode the redirect comes from the signed-in profile role (useEffect above).
    if (isDemo) return;
    const c = email.toLowerCase();
    const sa = c === 'superadmin@muj.manipal.edu' || c === 'it.admin@muj.manipal.edu';
    const ad = !sa && (c === COORDINATOR.EMAIL.toLowerCase() || c.includes('dorelal') || c.includes('admin') || c === 'patent.admin@muj.manipal.edu');
    setTimeout(() => navigate(sa ? '/superadmin/dashboard' : ad ? '/admin/dashboard' : '/dashboard', { replace: true }), 300);
  };

  const onRegister = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setOk(null);
    if (role !== 'student') return;
    if (regPwd !== regPwd2) { setErr('Passwords do not match.'); return; }
    if (regPwd.length < 6) { setErr('Password must be at least 6 characters.'); return; }
    const email = fullEmail(regUser);
    setBusy(true);
    const r = await registerUniversityAccount({ email, password: regPwd, fullName: regName, department: regDept, registrationNumber: regNo, phone: regPhone });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setOk('Registered! Redirecting…');
    setTimeout(() => navigate('/dashboard', { replace: true }), 400);
  };

  const loginLogos = (
    <div className="login-logos">
      <img src={mujLogo} alt="Manipal University Jaipur" className="login-logo-img" width={1024} height={281} />
      <div className="login-logo-divider" />
      <img src="/assets/muj-ecell-logo.png" alt="MUJ E-Cell" className="login-logo-img" width={288} height={285} />
    </div>
  );

  return (
    <>
      {/* Google Font */}
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,400;0,500;0,600;0,700&family=Playfair+Display:wght@600;700;800&display=swap" rel="stylesheet" />

      <div className="login-page">
        <picture className="login-bg" aria-hidden="true">
          <source srcSet="/assets/login-bg-night-800.webp" type="image/webp" />
          <img src="/assets/login-bg-night.png" alt="" width={787} height={353} />
        </picture>
        <div className="login-overlay" aria-hidden="true" />

        <div className="login-card-wrap">

          {step === 'role-select' ? (
            /* ═════════ STEP 1 — CHOOSE ROLE ═════════ */
            <div className="login-card" key="s1">
              <div className="login-accent" />

                <p className="login-welcome">WELCOME TO</p>
                {loginLogos}

                <p className="login-portal-label" style={{ marginBottom: 8 }}>E-Cell Patent Portal</p>
                <p className="login-subtext" style={{ marginBottom: 20 }}>Choose how you'd like to sign in</p>

                <div className="login-role-actions">
                  <button type="button" onClick={() => pick('admin')} className="login-blue-btn">
                    Sign in as MUJ Faculty / Admin
                    <ArrowRight size={16} style={{ opacity: .7 }} />
                  </button>
                  <button type="button" onClick={() => pick('student')} className="login-blue-btn">
                    Sign in as MUJ Student
                    <ArrowRight size={16} style={{ opacity: .7 }} />
                  </button>
                </div>
              </div>

           ) : (
            /* ═════════ STEP 2 — AUTH FORM ═════════ */
            <div className="login-card" key="s2">
              <div className="login-accent" />

                {/* back */}
                <button type="button" onClick={back} className="login-back-btn">
                  <ArrowLeft size={14} /> Back
                </button>

                {/* header */}
                <p className="login-welcome login-welcome--sm" style={{ marginBottom: 2 }}>WELCOME TO</p>
                {loginLogos}
                <p className="login-portal-label login-portal-label--sm">E-Cell Patent Portal</p>

                <h2 className="login-form-title">{tab === 'signin' ? 'Sign In' : 'Create Account'}</h2>
                <p className="login-role-chip" style={{ marginBottom: 16 }}>{role === 'admin' ? 'Faculty / Admin' : 'Student'}</p>

                {role === 'student' && (
                <div className="login-tabs">
                  {(['signin', 'register'] as const).map(t => (
                    <button key={t} type="button"
                      onClick={() => { setTab(t); setErr(null); setOk(null); }}
                      className={'login-tab-btn ' + (tab === t ? 'login-tab-btn--active' : 'login-tab-btn--inactive')}>
                      {t === 'signin' ? 'Sign In' : 'Register'}
                    </button>
                  ))}
                </div>
                )}

                {/* alerts */}
                {err && <div className="login-alert login-alert--err"><AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{err}</span></div>}
                {ok && <div className="login-alert login-alert--ok"><CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{ok}</span></div>}

                {tab === 'signin' ? (
                  <form onSubmit={onSignIn}>
                    {/* username */}
                    <div className="login-field-group">
                      <label className="login-label">Username</label>
                      <div className="login-field-row">
                        <input type="text" placeholder="e.g. aryaman.26020*****" value={username}
                          onChange={e => setUsername(e.target.value)} required autoFocus autoComplete="username" inputMode="email"
                          className="login-input login-input--flex" />
                        <span className="login-domain-tag">@muj.manipal.edu</span>
                      </div>
                    </div>

                    <div className="login-field-group">
                      <label className="login-label">Password</label>
                      <div className="login-password-field">
                        <input type={showPwd ? 'text' : 'password'} placeholder="Enter your password"
                          value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password"
                          className="login-password-input" />
                        <button type="button" className="login-password-toggle" aria-label={showPwd ? 'Hide password' : 'Show password'} aria-pressed={showPwd} onClick={() => setShowPwd(p => !p)}>
                          {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>

                    <div className="login-signin-row">
                      <button type="submit" disabled={busy} className="login-orange-btn">
                        {busy ? 'Signing In…' : 'Sign In'} <ArrowRight size={15} />
                      </button>
                      <button type="button" className="login-forgot-btn" onClick={() => setShowForgot(true)}>
                        Forgot Password?
                      </button>
                    </div>
                    {isDemo && (
                      <div className="login-demo-hint" data-testid="demo-accounts">
                        <span className="login-demo-title">Demo accounts</span>
                        {DEMO_ACCOUNTS.map((acc) => (
                          <button
                            key={acc.email}
                            type="button"
                            className="login-demo-email"
                            onClick={() => {
                              setUsername(acc.email);
                              setPassword(DEMO_PASSWORD);
                              setErr(null);
                              setOk(null);
                            }}
                          >
                            {acc.email}
                          </button>
                        ))}
                        <span className="login-demo-text">Password: {DEMO_PASSWORD}</span>
                      </div>
                    )}
                  </form>

                ) : (
                  <form onSubmit={onRegister}>
                    <div className="login-field-group">
                      <label className="login-label">University Email <span className="login-req">*</span></label>
                      <div className="login-field-row">
                        <input type="text" placeholder="username" value={regUser} onChange={e => setRegUser(e.target.value)} required
                          autoComplete="username" inputMode="email"
                          className="login-input login-input--flex" />
                        <span className="login-domain-tag login-domain-tag--sm">@muj.manipal.edu</span>
                      </div>
                    </div>

                    <div className="login-grid-2">
                      <div>
                        <label className="login-label">Full Name <span className="login-req">*</span></label>
                        <div className="login-field-icon-wrap">
                          <span className="login-field-icon"><User size={15} /></span>
                          <input type="text" placeholder="e.g. Aryaman Sharma" value={regName} onChange={e => setRegName(e.target.value)} required
                            autoComplete="name" className="login-input login-input--icon" />
                        </div>
                      </div>
                      <div>
                        <label className="login-label">Phone</label>
                        <div className="login-field-icon-wrap"><span className="login-field-icon"><Phone size={15} /></span>
                          <input type="tel" placeholder="98********" value={regPhone} onChange={e => setRegPhone(e.target.value)} autoComplete="tel" inputMode="tel" className="login-input login-input--icon" />
                        </div>
                      </div>
                    </div>

                    <div className="login-grid-2">
                      <div>
                        <label className="login-label">Department</label>
                        <div className="login-field-icon-wrap"><span className="login-field-icon"><Building size={15} /></span>
                          <input type="text" placeholder="e.g. CSE" value={regDept} onChange={e => setRegDept(e.target.value)} autoComplete="organization" className="login-input login-input--icon" />
                        </div>
                      </div>
                      <div>
                        <label className="login-label">Reg. No.</label>
                        <div className="login-field-icon-wrap"><span className="login-field-icon"><Hash size={15} /></span>
                          <input type="text" placeholder="e.g. 219301234" value={regNo} onChange={e => setRegNo(e.target.value)} autoComplete="off" className="login-input login-input--icon" />
                        </div>
                      </div>
                    </div>

                    <div className="login-grid-2">
                      <div>
                        <label className="login-label">Password <span className="login-req">*</span></label>
                        <div className="login-field-icon-wrap"><span className="login-field-icon"><Lock size={15} /></span>
                          <input type="password" placeholder="Min 6 chars" value={regPwd} onChange={e => setRegPwd(e.target.value)} required autoComplete="new-password" className="login-input login-input--icon" />
                        </div>
                      </div>
                      <div>
                        <label className="login-label">Confirm <span className="login-req">*</span></label>
                        <div className="login-field-icon-wrap"><span className="login-field-icon"><Lock size={15} /></span>
                          <input type="password" placeholder="Re-enter" value={regPwd2} onChange={e => setRegPwd2(e.target.value)} required autoComplete="new-password" className="login-input login-input--icon" />
                        </div>
                      </div>
                    </div>

                    <button type="submit" disabled={busy} className="login-orange-btn login-orange-btn--full">
                      {busy ? 'Registering…' : 'Complete Registration'} <ArrowRight size={15} />
                    </button>
                  </form>
                )}
                </div>
           )}
         </div>
       </div>

      {/* Forgot Password Dialog */}
      {showForgot && (
        <div className="login-dialog-overlay" onClick={() => setShowForgot(false)}>
          <div className="login-dialog-backdrop" />
          <div
            ref={forgotDialogRef}
            className="login-card login-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-forgot-title"
            onClick={e => e.stopPropagation()}
          >
              <button
                ref={forgotCloseRef}
                type="button"
                className="login-dialog-close"
                aria-label="Close"
                onClick={() => setShowForgot(false)}
              >
                <X size={20} />
              </button>
              <div className="login-accent" />
              {loginLogos}
              <h3 id="login-forgot-title" className="login-dialog-title">
                Forgot Password?
              </h3>
              <p className="login-dialog-copy">
                Please contact the <strong>E-Cell MUJ Admin</strong> or your department coordinator to reset your portal password.
              </p>
              <p className="login-dialog-help">
                You can reach out via email at<br />
                <a href="mailto:ecell@muj.manipal.edu">ecell@muj.manipal.edu</a>
              </p>
              <div className="login-dialog-actions">
                <button type="button" onClick={() => setShowForgot(false)} className="login-orange-btn">
                  Got it
                </button>
              </div>
            </div>
        </div>
      )}
    </>
  );
};

export default LoginPage;
