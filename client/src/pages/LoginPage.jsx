import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  confirmAdult,
  confirmMinor,
  enableGuestPlay,
  readAgeGate,
} from '../auth/ageGate';
import { LanguagePicker } from '../i18n/LanguagePicker.jsx';
import { useI18n } from '../i18n/I18nContext.jsx';
import { PATHS, navigate } from '../lib/nav';
import { SiteLink } from '../lib/SiteLink.jsx';
import { BRAND } from './siteContent';
import './LoginPage.css';

function GoogleButton({ busy, disabled, onClick, label, busyLabel }) {
  return (
    <button type="button" className="login-google" onClick={onClick} disabled={disabled || busy}>
      <span className="login-google-icon" aria-hidden="true">
        G
      </span>
      {busy ? busyLabel : label}
    </button>
  );
}

function AgeConfirmCard({ displayName, isGuest, onConfirmed, onMinor }) {
  const { t } = useI18n();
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
        <strong>{t('blockedTitle')}</strong>
        <p>{t('blockedBody')}</p>
        <div className="login-blocked-links">
          <SiteLink to={PATHS.about}>{t('about')}</SiteLink>
          <SiteLink to={PATHS.faq}>{t('faq')}</SiteLink>
          <SiteLink to={PATHS.support}>{t('support')}</SiteLink>
        </div>
        <button
          type="button"
          className="login-guest"
          onClick={() => {
            setAgeStatus('unknown');
            setIsAdult(false);
          }}
        >
          {t('actually18')}
        </button>
      </div>
    );
  }

  return (
    <>
      {displayName ? (
        <p className="login-signed-as">
          {t('signedInAs')} <strong>{displayName}</strong>
        </p>
      ) : isGuest ? (
        <p className="login-signed-as">{t('continuingGuest')}</p>
      ) : null}

      <label className="login-check">
        <input type="checkbox" checked={isAdult} onChange={(e) => setIsAdult(e.target.checked)} />
        <span>{t('adultCheck')}</span>
      </label>

      <p className="login-muted">
        {t('agreeLead')} <SiteLink to={PATHS.terms}>{t('terms')}</SiteLink> {t('andWord')}{' '}
        <SiteLink to={PATHS.privacy}>{t('privacy')}</SiteLink>.
      </p>

      <button type="button" className="login-google" onClick={enterTables} disabled={!isAdult}>
        {t('enterTables')}
      </button>

      <button type="button" className="login-underage" onClick={markMinor}>
        {t('under18')}
      </button>
    </>
  );
}

export function LoginPage({ loading = false, registered = false, onGateChange }) {
  const { t } = useI18n();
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
        <p className="login-muted">{t('checkingSession')}</p>
      </section>
    );
  }

  if (registered) {
    return (
      <section className="login-hero" aria-label={t('confirmAgeTitle')}>
        <div className="login-hero-lang">
          <LanguagePicker />
        </div>
        <p className="login-kicker">{BRAND}</p>
        <h1>{t('confirmAgeTitle')}</h1>
        <p className="login-lead">{t('confirmAgeLead')}</p>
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
    <section className="login-hero" aria-label={t('signIn')}>
      <div className="login-hero-lang">
        <LanguagePicker />
      </div>
      <p className="login-kicker">{BRAND}</p>
      <h1>{t('signInTitle')}</h1>
      <p className="login-lead">{t('signInLead')}</p>

      <div className="login-card">
        {configured ? (
          <>
            <GoogleButton
              busy={busy}
              disabled={!configured}
              onClick={() => signInWithGoogle()}
              label={t('continueGoogle')}
              busyLabel={t('redirecting')}
            />
            <p className="login-muted">{t('afterGoogleAge')}</p>
          </>
        ) : (
          <>
            <p className="login-muted">{t('guestHint')}</p>
            <button type="button" className="login-guest" onClick={enterGuest}>
              {t('continueGuest')}
            </button>
          </>
        )}
        {authError && <p className="login-error">{authError}</p>}
      </div>
    </section>
  );
}
