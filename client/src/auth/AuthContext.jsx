import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured, getAuthRedirectUrl } from '../lib/supabase';
import {
  ensureProfile,
  displayNameFromUser,
  updateProfileHistory,
  syncProfileBalance,
  fetchRoomSession,
} from '../lib/profile';

const AuthContext = createContext(null);

const AUTH_USER_KEY = 'skmAuthUserId';
const ROOM_SESSION_KEY = 'roomSession';

function persistAuthUserId(id) {
  try {
    if (id) localStorage.setItem(AUTH_USER_KEY, id);
    else localStorage.removeItem(AUTH_USER_KEY);
  } catch {
    /* ignore */
  }
}

function mergeRemoteRoomSession(remote) {
  if (!remote?.room_id) return;
  try {
    const raw = localStorage.getItem(ROOM_SESSION_KEY);
    const local = raw ? JSON.parse(raw) : null;
    if (local?.roomId) return; // local wins while actively in a table
    localStorage.setItem(
      ROOM_SESSION_KEY,
      JSON.stringify({
        roomId: remote.room_id,
        gameType: remote.game_type || '',
        playerName: remote.player_name || '',
        userId: remote.user_id,
      }),
    );
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const hydrateProfile = useCallback(async (nextUser) => {
    if (!nextUser) {
      setProfile(null);
      persistAuthUserId(null);
      return null;
    }
    persistAuthUserId(nextUser.id);
    const [p, remoteRoom] = await Promise.all([
      ensureProfile(nextUser),
      fetchRoomSession(nextUser.id),
    ]);
    mergeRemoteRoomSession(remoteRoom);
    setProfile(p);
    return p;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const s = data?.session || null;
      setSession(s);
      setUser(s?.user || null);
      hydrateProfile(s?.user || null).finally(() => {
        if (alive) setLoading(false);
      });
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user || null);
      setAuthError('');
      await hydrateProfile(nextSession?.user || null);
      setLoading(false);
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, [hydrateProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError('');
    if (!isSupabaseConfigured || !supabase) {
      setAuthError(
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, and enable the Google provider.',
      );
      return { error: 'not_configured' };
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getAuthRedirectUrl(),
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });
      if (error) {
        setAuthError(error.message);
        return { error };
      }
      return { data };
    } catch (err) {
      const message = err?.message || 'Google sign-in failed.';
      setAuthError(message);
      return { error: message };
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError('');
    if (!supabase) return;
    setBusy(true);
    try {
      await supabase.auth.signOut();
      setSession(null);
      setUser(null);
      setProfile(null);
      persistAuthUserId(null);
    } finally {
      setBusy(false);
    }
  }, []);

  const pushHistory = useCallback(
    async (entries) => {
      if (!user?.id) return;
      await updateProfileHistory(user.id, entries);
      setProfile((prev) => (prev ? { ...prev, history: entries, games_played: entries.length } : prev));
    },
    [user],
  );

  const pushBalance = useCallback(
    async (balance) => {
      if (!user?.id) return;
      await syncProfileBalance(user.id, balance);
      setProfile((prev) => (prev ? { ...prev, balance } : prev));
    },
    [user],
  );

  const displayName = useMemo(() => {
    if (profile?.username) return profile.username;
    if (user) return displayNameFromUser(user);
    return '';
  }, [profile, user]);

  const value = useMemo(
    () => ({
      configured: isSupabaseConfigured,
      loading,
      busy,
      session,
      user,
      profile,
      authError,
      displayName,
      isSignedIn: Boolean(user),
      signInWithGoogle,
      signOut,
      pushHistory,
      pushBalance,
    }),
    [
      loading,
      busy,
      session,
      user,
      profile,
      authError,
      displayName,
      signInWithGoogle,
      signOut,
      pushHistory,
      pushBalance,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      configured: false,
      loading: false,
      busy: false,
      session: null,
      user: null,
      profile: null,
      authError: '',
      displayName: '',
      isSignedIn: false,
      signInWithGoogle: async () => ({ error: 'no_provider' }),
      signOut: async () => {},
      pushHistory: async () => {},
      pushBalance: async () => {},
    };
  }
  return ctx;
}
