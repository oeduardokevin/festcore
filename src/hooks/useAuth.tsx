import { useEffect, useState, useRef } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase, getSafeSession } from "@/integrations/supabase/client";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    // BUG-009: use a ref (not stale closure over `loading`) to guard the fallback timer
    const resolvedRef = { current: false };

    const resolve = (s: Session | null) => {
      if (!mounted) return;
      resolvedRef.current = true;
      clearTimeout(timer);
      setSession(s);
      setUser(s?.user ?? null);
      setLoading(false);
    };

    // Fallback — fires only if both onAuthStateChange AND getSafeSession fail/hang
    const timer = setTimeout(() => {
      if (mounted && !resolvedRef.current) {
        console.warn('[useAuth] Tempo limite estourou. Liberando tela.');
        resolvedRef.current = true;
        setLoading(false);
      }
    }, 12000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, s) => resolve(s ?? null)
    );

    getSafeSession()
      .then(({ data: { session: s } }) => resolve(s))
      .catch(() => { if (mounted && !resolvedRef.current) { resolvedRef.current = true; clearTimeout(timer); setLoading(false); } });

    return () => {
      mounted = false;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      console.warn('[signOut] server error, forcing local cleanup', e);
    } finally {
      // Clear ALL supabase storage keys safely
      Object.keys(localStorage)
        .filter(k => k.startsWith('sb-'))
        .forEach(k => localStorage.removeItem(k));
      localStorage.removeItem('tenant_slug');
      sessionStorage.clear();
      setSession(null);
      setUser(null);
      window.location.replace('/auth');
    }
  };

  return { session, user, loading, signOut };
}
