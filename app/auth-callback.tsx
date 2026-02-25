import 'react-native-url-polyfill/auto';
import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { supabase } from 'lib/supabase';
import { registerForPushNotifications } from 'lib/notifications';


export default function AuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const handledRef = useRef(false);

  const syncPushTokenToSupabase = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      if (!user) return;

      const token = await registerForPushNotifications();
      if (!token) return;

      const { error } = await supabase
        .from('users')
        .update({ expo_push_token: token })
        .eq('id', user.id);

      if (error) console.warn('[AuthCallback] push token save failed:', error.message);
    } catch (e) {
      console.warn('[AuthCallback] push token sync failed:', e);
    }
  };

  const finalizeToApp = async () => {
    const { data } = await supabase.auth.getSession();
    router.replace(data?.session ? '/' : '/auth');
  };

  const handleFromFullUrl = async (url: string) => {
    if (handledRef.current) return;
    handledRef.current = true;

    try {
      const u = new URL(url);

      const hash = (u.hash || '').startsWith('#') ? u.hash.slice(1) : u.hash;
      const hashParams = new URLSearchParams(hash);
      const queryParams = new URLSearchParams(
        (u.search || '').startsWith('?') ? u.search.slice(1) : u.search
      );

      const access_token = hashParams.get('access_token') ?? queryParams.get('access_token');
      const refresh_token = hashParams.get('refresh_token') ?? queryParams.get('refresh_token');
      const code = queryParams.get('code') ?? hashParams.get('code');

      if (access_token && refresh_token) {
        const { error } = await supabase.auth.setSession({ access_token, refresh_token });
        if (error) throw error;
        await syncPushTokenToSupabase();
        await finalizeToApp();
        return;
      }

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
        await syncPushTokenToSupabase();
        await finalizeToApp();
        return;
      }

      router.replace('/auth');
    } catch (e) {
      console.error('[AuthCallback] Failed to process URL:', e);
      router.replace('/auth');
    }
  };

  useEffect(() => {
    // 1) FIRST: params from Expo Router (best for cold starts / PKCE)
    const code = typeof params.code === 'string' ? params.code : undefined;
    const access_token = typeof params.access_token === 'string' ? params.access_token : undefined;
    const refresh_token = typeof params.refresh_token === 'string' ? params.refresh_token : undefined;

    if (access_token && refresh_token) {
      (async () => {
        handledRef.current = true;
        const { error } = await supabase.auth.setSession({ access_token, refresh_token });
        if (error) {
          console.error('[AuthCallback] setSession failed:', error);
          router.replace('/auth');
          return;
        }
        await syncPushTokenToSupabase(); // <-- ADD THIS
        await finalizeToApp();
      })();
      return;
    }

    if (code) {
      (async () => {
        handledRef.current = true;
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error('[AuthCallback] exchangeCodeForSession failed:', error);
          router.replace('/auth');
          return;
        }
        await syncPushTokenToSupabase(); // <-- ADD THIS
        await finalizeToApp();
      })();
      return;
    }

    // 2) FALLBACK: full URL parsing (hash tokens, etc)
    const sub = Linking.addEventListener('url', ({ url }) => url && handleFromFullUrl(url));

    (async () => {
      const initialUrl = await Linking.getInitialURL();
      if (initialUrl) await handleFromFullUrl(initialUrl);
      else setTimeout(finalizeToApp, 600);
    })();

    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator />
    </View>
  );
}
