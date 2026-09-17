import { useAuth } from '../auth/AuthContext';
import { WalletDeposit } from './WalletDeposit';
import './AuthPanel.css';

/**
 * Dedicated Google auth panel for the casino lobby.
 */
export function AuthPanel() {
  const {
    configured,
    loading,
    busy,
    isSignedIn,
    user,
    profile,
    displayName,
    authError,
    signInWithGoogle,
    signOut,
  } = useAuth();

  if (loading) {
    return (
      <section className="auth-panel" aria-busy="true">
        <p className="auth-muted">Checking your session…</p>
      </section>
    );
  }

  if (isSignedIn) {
    const email = user?.email || '';
    const balance = profile?.balance ?? '—';
    const avatar = profile?.avatar_url || user?.user_metadata?.avatar_url;
    return (
      <section className="auth-panel is-signed-in" aria-label="Account">
        <div className="auth-identity">
          {avatar ? (
            <img className="auth-avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
          ) : (
            <div className="auth-avatar auth-avatar-fallback">
              {(displayName || 'P').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <strong>{displayName || 'Player'}</strong>
            <p className="auth-muted">{email}</p>
            <p className="auth-balance">
              Balance <strong>${Number(balance).toFixed?.(0) ?? balance}</strong>
              {profile?.games_played != null ? ` · ${profile.games_played} hands logged` : ''}
            </p>
          </div>
        </div>
        <button type="button" className="ghost auth-signout" onClick={() => signOut()} disabled={busy}>
          Sign out
        </button>
        <WalletDeposit />
      </section>
    );
  }

  return (
    <section className="auth-panel" aria-label="Sign in">
      <div className="auth-copy">
        <h2>Sign Up / Sign In</h2>
        <p>Use your Google account to keep chips, username, and history across Shan Koe Mee, Poker, and Ludo.</p>
      </div>
      <button
        type="button"
        className="auth-google-btn"
        onClick={() => signInWithGoogle()}
        disabled={busy || !configured}
      >
        <span className="auth-google-icon" aria-hidden="true">
          G
        </span>
        {busy ? 'Redirecting…' : 'Sign Up / Sign In with Google'}
      </button>
      {!configured && (
        <p className="auth-hint">
          Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, enable Google in
          Supabase Auth, and set the redirect URL to this site origin.
        </p>
      )}
      {authError && <p className="auth-error">{authError}</p>}
    </section>
  );
}
