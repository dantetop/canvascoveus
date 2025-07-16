import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from 'lib/supabase';
import { useRouter } from 'expo-router';
import type { Session } from '@supabase/supabase-js';

interface AuthGuardProps {
  children: React.ReactNode;
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    const checkSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (isMounted) {
          if (error || !data.session) {
            setSession(null);
          } else {
            setSession(data.session);
          }
        }
      } catch (err) {
        console.error('AuthGuard exception:', err);
        if (isMounted) setSession(null);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    checkSession();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
        // Delay navigation slightly to avoid context crash
        setTimeout(() => router.replace('/auth'), 10);
      } else {
        setSession(session);
      }
    });

    return () => {
      isMounted = false;
      listener?.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    // Avoid calling router too early
    if (!loading && session === null) {
      // Slight delay ensures ReactContext is ready
      setTimeout(() => router.replace('/auth'), 10);
    }
  }, [loading, session]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  if (!session) return null;

  return <>{children}</>;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
});
