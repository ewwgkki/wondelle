import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { ensureAnonymousSession, supabase } from '@/lib/supabase';

export type AuthSessionState = {
  session: Session | null;
  isAnonymous: boolean;
  loading: boolean;
};

/**
 * Keeps a screen in sync with the current Supabase auth session (anonymous
 * or registered) so Account UI can react to login/logout without every
 * screen re-implementing its own subscription.
 */
export function useAuthSession(): AuthSessionState {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    ensureAnonymousSession()
      .then((initialSession) => {
        if (!cancelled) {
          setSession(initialSession);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!cancelled) setSession(nextSession);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  return {
    session,
    isAnonymous: session?.user.is_anonymous ?? true,
    loading,
  };
}
