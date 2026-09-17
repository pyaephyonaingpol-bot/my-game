import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  canEnableSignIn,
  confirmAdult,
  confirmMinor,
  enableGuestPlay,
  readAgeGate,
  saveAgreements,
} from '../auth/ageGate';
import { PATHS, navigate } from '../lib/nav';
import { SiteLink } from '../lib/SiteLink.jsx';
import { AGE_COPY, BRAND } from './siteContent';
import './LoginPage.css';

function GoogleButton({ busy, disabled, onClick, label }) {
  return (
    <button type="button" className="login-google" onClick={onClick} disabled={disabled || busy}>
      <span className="login-google-icon" aria-hidden="true">
        G
      </span>
      {busy ? 'Redirecting…' : label}
    </button>
  );
}

export function LoginPage({ loading = false }) {
  const { configured, busy, authError, signInWithGoogle, isSignedIn } = useAuth();
  const initial = useMemo(() => readAgeGate(), []);
  const [ageStatus, setAgeStatus] = useState(initial.status);
  const [acceptedTerms, setAcceptedTerms] = useState(Boolean(initial.acceptedTerms));
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(Boolean(initial.acceptedPrivacy));
  const [acceptedConduct, setAcceptedConduct] = useState(Boolean(initial.acceptedConduct));
  const [guestError, setGuestError] = useState('');

  const ready = canEnableSignIn({
    ageStatus,
    acceptedTerms,
    acceptedPrivacy,
    acceptedConduct,
  });

  const persistAgreements = (patch) => {
    const saved = saveAgreements(patch);
    setAcceptedTerms(Boolean(saved.acceptedTerms));
    setAcceptedPrivacy(Boolean(saved.acceptedPrivacy));
    setAcceptedConduct(Boolean(saved.acceptedConduct));
  };

  useEffect(() => {
    if (ready && isSignedIn) navigate(PATHS.lobby);
  }, [ready, isSignedIn]);

  const onAdult = () => {
    const saved = confirmAdult();
    setAgeStatus(saved.status);
    setGuestError('');
  };

  const onMinor = () => {
    confirmMinor();
    setAgeStatus('minor');
  };

  const enterGuest = () => {
    if (!ready) {
      setGuestError('Confirm 18+ and accept the policies first.');
      return;
    }
    enableGuestPlay();
    navigate(PATHS.lobby);
  };

  if (loading) {
    return (
      <section className="login-card" aria-busy="true">
        <p className="login-muted">Checking your session…</p>
      </section>
    );
  }

  return (
    <section className="login-hero" aria-label="Sign in">
      <p className="login-kicker">{BRAND}</p>
      <h1>Sign in to sit at a table</h1>
      <p className="login-lead">
        {AGE_COPY.body}
        <br />
        <span lang="my">{AGE_COPY.bodyMy}</span>
      </p>

      <div className="login-card">
        <div className="login-age-head">
          <span className="login-age-badge">{AGE_COPY.badge}</span>
          <div>
            <h2>
              {AGE_COPY.headline} <span lang="my">/ {AGE_COPY.headlineMy}</span>
            </h2>
            <p>Authorization is required before Google sign-in or guest play.</p>
          </div>
        </div>

        {ageStatus === 'minor' ? (
          <div className="login-blocked" role="alert">
            <strong>
              {AGE_COPY.blockedTitle} <span lang="my">/ {AGE_COPY.blockedTitleMy}</span>
            </strong>
            <p>
              {AGE_COPY.blocked}
              <br />
              <span lang="my">{AGE_COPY.blockedMy}</span>
            </p>
            <div className="login-blocked-links">
              <SiteLink to={PATHS.about}>About</SiteLink>
              <SiteLink to={PATHS.faq}>FAQ</SiteLink>
              <SiteLink to={PATHS.support}>Support</SiteLink>
            </div>
            <button type="button" className="login-guest" onClick={onAdult}>
              I am actually 18 or older
            </button>
          </div>
        ) : (
          <>
            <div className="login-age-actions" role="group" aria-label="Age authorization">
              <button
                type="button"
                className={`login-age-btn ${ageStatus === 'adult' ? 'is-on' : ''}`}
                onClick={onAdult}
              >
                {AGE_COPY.adult}
                <small lang="my">{AGE_COPY.adultMy}</small>
              </button>
              <button type="button" className="login-age-btn login-age-btn--warn" onClick={onMinor}>
                {AGE_COPY.minor}
                <small lang="my">{AGE_COPY.minorMy}</small>
              </button>
            </div>

            <label className="login-check">
              <input
                type="checkbox"
                checked={acceptedTerms}
                disabled={ageStatus !== 'adult'}
                onChange={(e) => persistAgreements({ acceptedTerms: e.target.checked })}
              />
              <span>
                {AGE_COPY.terms}{' '}
                <SiteLink to={PATHS.terms}>Terms</SiteLink>
                <br />
                <small lang="my">{AGE_COPY.termsMy}</small>
              </span>
            </label>
            <label className="login-check">
              <input
                type="checkbox"
                checked={acceptedPrivacy}
                disabled={ageStatus !== 'adult'}
                onChange={(e) => persistAgreements({ acceptedPrivacy: e.target.checked })}
              />
              <span>
                {AGE_COPY.privacy}{' '}
                <SiteLink to={PATHS.privacy}>Privacy</SiteLink>
                <br />
                <small lang="my">{AGE_COPY.privacyMy}</small>
              </span>
            </label>
            <label className="login-check">
              <input
                type="checkbox"
                checked={acceptedConduct}
                disabled={ageStatus !== 'adult'}
                onChange={(e) => persistAgreements({ acceptedConduct: e.target.checked })}
              />
              <span>
                {AGE_COPY.conduct}{' '}
                <SiteLink to={PATHS.responsible}>Responsible play</SiteLink>
                <br />
                <small lang="my">{AGE_COPY.conductMy}</small>
              </span>
            </label>

            <GoogleButton
              busy={busy}
              disabled={!ready || !configured}
              onClick={() => signInWithGoogle()}
              label="Sign Up / Sign In with Google"
            />

            {!configured && (
              <>
                <p className="login-muted">
                  Google is not configured on this server. After 18+ authorization you can continue
                  as a guest for demo play.
                </p>
                <button type="button" className="login-guest" onClick={enterGuest} disabled={!ready}>
                  Continue as guest
                </button>
              </>
            )}
            {guestError && <p className="login-error">{guestError}</p>}
            {authError && <p className="login-error">{authError}</p>}
          </>
        )}
      </div>
    </section>
  );
}
