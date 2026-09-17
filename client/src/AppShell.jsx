import { useEffect, useState } from 'react';
import { useAuth } from './auth/AuthContext';
import { isSupabaseConfigured } from './lib/supabase';
import { canAccessTables, isGuestPlay, isRegistered, readAgeGate } from './auth/ageGate';
import { matchRoute, PATHS, navigate } from './lib/nav';
import { usePath } from './lib/usePath.js';
import { SiteChrome } from './pages/SiteChrome.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { LegalPage } from './pages/LegalPages.jsx';
import App from './App.jsx';

function readGate() {
  return {
    ageStatus: readAgeGate().status,
    guestPlay: isGuestPlay(),
  };
}

export function AppShell() {
  const path = usePath();
  const route = matchRoute(path);
  const { isSignedIn, loading } = useAuth();
  const [gate, setGate] = useState(readGate);

  const refreshGate = () => setGate(readGate());

  const registered = isRegistered({
    isSignedIn,
    authConfigured: isSupabaseConfigured,
    guestPlay: gate.guestPlay,
  });
  const allowed = canAccessTables({
    ageStatus: gate.ageStatus,
    isSignedIn,
    authConfigured: isSupabaseConfigured,
    guestPlay: gate.guestPlay,
  });

  useEffect(() => {
    if (loading) return;
    if (!allowed && (route.kind === 'app' || route.kind === 'unknown')) {
      navigate(PATHS.home);
      return;
    }
    if (allowed && route.kind === 'login') {
      navigate(PATHS.lobby);
    }
  }, [loading, allowed, route.kind]);

  if (route.kind === 'legal') {
    return (
      <SiteChrome backToLobby={allowed}>
        <LegalPage slug={route.slug} />
      </SiteChrome>
    );
  }

  if (loading) {
    return (
      <SiteChrome>
        <LoginPage loading />
      </SiteChrome>
    );
  }

  if (!allowed) {
    return (
      <SiteChrome>
        <LoginPage registered={registered} onGateChange={refreshGate} />
      </SiteChrome>
    );
  }

  return <App />;
}
