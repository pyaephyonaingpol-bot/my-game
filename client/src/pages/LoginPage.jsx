import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  confirmAdult,
  confirmMinor,
  enableGuestPlay,
  readAgeGate,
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

function AgeConfirmCard({ displayName, isGuest, onConfirmed, onMinor }) {
  const initial = useMemo(() => readAgeGate(), []);
  const [ageStatus, setAgeStatus] = useState(initial.status);
  const [isAdult, setIsAdult] = useState(initial.status === 'adult');

  const enterTables = () => {
    if (!isAdult) return;
    confirmAdult();
    setAgeStatus('adult');
    onConfirmed?.();
    navigate(PATHS.lobby);
  };

  const markMinor = () => {
    confirmMinor();
    setAgeStatus('minor');
    setIsAdult(false);
    onMinor?.();
  };

  if (ageStatus === 'minor') {
    return (
      <div className="login-blocked" role="alert">
        <strong>{AGE_COPY.blockedTitle}</strong>
        <p>{AGE_COPY.blocked}</p>
        <div className="login-blocked-links">
          <SiteLink to={PATHS.about}>About</SiteLink>
          <SiteLink to={PATHS.faq}>FAQ</SiteLink>
          <SiteLink to={PATHS.support}>Support</SiteLink>
        </div>
        <button
          type="button"
          className="login-guest"
          onClick={() => {
            setAgeStatus('unknown');
            setIsAdult(false);
          }}
        >
          I am actually 18 or older
        </button>
      </div>
    );
  }

  return (
    <>
      {displayName ? (
        <p className="login-signed-as">
          Signed in as <strong>{displayName}</strong>
        </p>
      ) : isGuest ? (
        <p className="login-signed-as">Continuing as a guest</p>
      ) : null}

      <label className="login-check">
        <input type="checkbox" checked={isAdult} onChange={(e) => setIsAdult(e.target.checked)} />
        <span>{AGE_COPY.adult}</span>
      </label>

      <p className="login-muted">
        By entering the tables you agree to the <SiteLink to={PATHS.terms}>Terms</SiteLink> and{' '}
        <SiteLink to={PATHS.privacy}>Privacy Policy</SiteLink>.
      </p>

      <button type="button" className="login-google" onClick={enterTables} disabled={!isAdult}>
        Enter tables
      </button>

      <button type="button" className="login-underage" onClick={markMinor}>
        {AGE_COPY.minor}
      </button>
    </>
  );
}

export function LoginPage({ loading = false, registered = false, onGateChange }) {
  const { configured, busy, authError, signInWithGoogle, isSignedIn, displayName } = useAuth();

  useEffect(() => {
    if (registered && isSignedIn && readAgeGate().status === 'adult') {
      navigate(PATHS.lobby);
    }
  }, [registered, isSignedIn]);

  const enterGuest = () => {
    enableGuestPlay();
    onGateChange?.();
  };

  if (loading) {
    return (
      <section className="login-card" aria-busy="true">
        <p className="login-muted">Checking your session…</p>
      </section>
    );
  }

  if (registered) {
    return (
      <section className="login-hero" aria-label="Confirm age">
        <p className="login-kicker">{BRAND}</p>
        <h1>{AGE_COPY.headline}</h1>
        <p className="login-lead">{AGE_COPY.afterSignup}</p>
        <div className="login-card">
          <AgeConfirmCard
            displayName={displayName}
            isGuest={!isSignedIn}
            onConfirmed={onGateChange}
            onMinor={onGateChange}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="login-hero" aria-label="Sign in">
      <p className="login-kicker">{BRAND}</p>
      <h1>Sign in to sit at a table</h1>
      <p className="login-lead">{AGE_COPY.body}</p>

      <div className="login-card">
        {configured ? (
          <>
            <GoogleButton
              busy={busy}
              disabled={!configured}
              onClick={() => signInWithGoogle()}
              label="Continue with Google"
            />
            <p className="login-muted">You will confirm you are 18 or older after you sign in.</p>
          </>
        ) : (
          <>
            <p className="login-muted">
              Google is not configured on this server. Continue as a guest for demo play, then
              confirm you are 18 or older.
            </p>
            <button type="button" className="login-guest" onClick={enterGuest}>
              Continue as guest
            </button>
          </>
        )}
        {authError && <p className="login-error">{authError}</p>}
      </div>
    </section>
  );
}
