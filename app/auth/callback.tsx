import { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import * as Linking from 'expo-linking';

export default function AuthCallback() {
  const router = useRouter();
  const { colors } = useTheme();

  useEffect(() => {
    const handleRedirect = async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        console.log('🔗 Initial URL:', initialUrl);

        if (initialUrl) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(initialUrl);
          console.log('✅ Exchanged session:', data, error);

          if (error || !data.session) {
            Alert.alert('Session Error', 'No valid session found. Please log in again.');
            return;
          }

          // Success — user is now authenticated
          router.replace('/callback'); // change if your home screen has another name
        } else {
          Alert.alert('Account Confirmed', 'Please log in to continue');
        }
      } catch (err) {
        console.error('Callback error:', err);
        Alert.alert('Error', 'Something went wrong during authentication.');
      }
    };

    handleRedirect();
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.text, { color: colors.text }]}>
        ✅ Email confirmed. Welcome to Canvas Cove!
      </Text>
      <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  text: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
});
