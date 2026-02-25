import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { supabase } from 'lib/supabase';
import { useRouter } from 'expo-router';
import AuthForm from '@components/AuthForm';
import { useTheme } from '@components/ThemeSettings';
import * as Linking from 'expo-linking';

export default function AuthScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
  const handleUrl = async (event: { url: string }) => {
    try {
      const { data, error } = await supabase.auth.getSessionFromUrl(event.url);
      if (error || !data.session) return;
      await supabase.auth.setSession(data.session);
      router.replace('/');
    } catch (err) {
      console.error(err);
    }
  };




   const subscription = Linking.addEventListener('url', handleUrl);
  
      // 2️⃣ Handle cold start
      (async () => {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) handleUrl({ url: initialUrl });
      })();
  
      return () => {
        subscription.remove();
      };
    }, []);


  useEffect(() => {
    let mounted = true;

    const checkSession = async () => {
      try {
        // 1️⃣ Get any existing session (email/password or Google)
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) console.warn('Session check error:', error.message);

        // 2️⃣ If session exists, redirect immediately
        if (mounted && session) {
  setTimeout(() => router.replace('/'), 50);
}
      } catch (err) {
        console.error('Auth session check failed:', err);
      } finally {
        if (mounted) setChecking(false);
      }
    };

    checkSession();

    // Listen for live auth state changes
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
     if (session && (event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
  setTimeout(() => router.replace('/'), 0);
}
if (event === 'SIGNED_OUT') {
  setTimeout(() => router.replace('/auth'), 0);
}
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe?.();
    };
  }, []);

  const handleAuthSuccess = () => {
    setTimeout(() => router.replace('/'), 0);
  };

  if (checking) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AuthForm onAuthSuccess={handleAuthSuccess} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
