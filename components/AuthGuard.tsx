import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from 'lib/supabase';
import { useRouter } from 'expo-router';
import { registerForPushNotifications } from 'lib/notifications';


interface AuthGuardProps {
  children: React.ReactNode;
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const [session, setSession] = useState<any>(undefined); // undefined = loading, null = no session
  const router = useRouter();
  const pushSyncedRef = React.useRef(false);



  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        // 1️⃣ Check if a session already exists
        const { data: { session } } = await supabase.auth.getSession();

        if (isMounted) {
          setSession(session ?? null);
        }
      } catch (err) {
        console.error('AuthGuard session check failed:', err);
        if (isMounted) setSession(null);
      }
    };

    restoreSession();

    // 2️⃣ Listen for live auth changes
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      setSession(session ?? null);
    });

    return () => {
      isMounted = false;
      listener?.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    // run once per app launch (prevents repeated writes)
    if (pushSyncedRef.current) return;
    pushSyncedRef.current = true;

    (async () => {
      try {
        const token = await registerForPushNotifications();
        if (!token) return;

        const { error } = await supabase
          .from('users')
          .update({ expo_push_token: token })
          .eq('id', userId);

        if (error) console.warn('[PushToken] save failed:', error.message);
      } catch (e) {
        console.warn('[PushToken] sync failed:', e);
      }
    })();
  }, [session?.user?.id]);

  // 3️⃣ Redirect if session is explicitly null (after initial load)
  useEffect(() => {
  if (session === null) {
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) router.replace('/auth');
    }, 300);
    return () => clearTimeout(t);
  }
}, [session]);

  // 4️⃣ While restoring/loading
  if (session === undefined) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  // 5️⃣ Only render children if session exists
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
