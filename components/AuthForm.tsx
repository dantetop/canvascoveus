import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { registerForPushNotifications } from 'lib/notifications';
import * as Linking from 'expo-linking';
import { AntDesign } from '@expo/vector-icons';

interface AuthFormProps {
  onAuthSuccess: () => void;
}

export default function AuthForm({ onAuthSuccess }: AuthFormProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthday, setBirthday] = useState('');
  const [loading, setLoading] = useState(false);
  const [showVerification, setShowVerification] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Optional: check current user on mount (safe to keep, but not required)
  useEffect(() => {
    const checkUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) console.error('AuthForm user check error:', error.message);
      // no-op
      void data;
    };
    checkUser();
  }, []);

  const formatBirthday = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 8); // MMDDYYYY
    const mm = digits.slice(0, 2);
    const dd = digits.slice(2, 4);
    const yyyy = digits.slice(4, 8);

    if (digits.length <= 2) return mm;
    if (digits.length <= 4) return `${mm}/${dd}`;
    return `${mm}/${dd}/${yyyy}`;
  };

  // Validate birthday (must be >=16)
  const validateAge = (birthdayStr: string) => {
    const parts = birthdayStr.trim().split('/');
    if (parts.length !== 3) return false;

    const month = parseInt(parts[0], 10) - 1;
    const day = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);

    const birthDate = new Date(year, month, day);
    if (isNaN(birthDate.getTime())) return false;

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;

    return age >= 16;
  };

  // Save Expo push token for current user
  const savePushToken = async (userId: string) => {
    const token = await registerForPushNotifications();
    if (!token) {
      console.log('No push token (probably Android), skipping save.');
      return;
    }

    const { error } = await supabase
      .from('users')
      .update({ expo_push_token: token })
      .eq('id', userId);

    if (error) {
      console.log('savePushToken update error:', error.message);
    }
  };

  // ✅ Keep your exact Google logic
  const handleGoogleAuth = async () => {
    try {
      setLoading(true);

      const redirectTo = Linking.createURL('auth-callback'); // -> canvascove://auth-callback in production
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) throw error;

      if (data.url) await Linking.openURL(data.url);
    } catch (e: any) {
      Alert.alert('Google login failed', e?.message ?? 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async () => {
    // clear old verification button when switching modes / retrying
    setShowVerification(false);

    const emailClean = email.trim().toLowerCase();

    if (!emailClean || !password || (!isLogin && !birthday)) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (!isLogin && !validateAge(birthday)) {
      Alert.alert('Error', 'You must be at least 16 to use this app.');
      return;
    }

    if (password.length < 8) {
      Alert.alert('Error', 'Password must be at least 8 characters');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        // --- LOGIN FLOW ---
        const { data, error } = await supabase.auth.signInWithPassword({
          email: emailClean,
          password,
        });

        if (error) {
          // Supabase often returns "Email not confirmed" when confirmations are on
          if (error.message?.toLowerCase().includes('email not confirmed')) {
            setShowVerification(true);
            Alert.alert('Email Not Verified', 'Check your email for the verification link.');
            return;
          }
          throw error;
        }

        const userId = data.user?.id;
        if (userId) {
          await savePushToken(userId);
        }

        onAuthSuccess();
      } else {
        // --- SIGNUP FLOW ---
        // Use auth-callback for email verification links (NOT reset_password)
        const emailRedirectTo = Linking.createURL('auth-callback'); // canvascove://auth-callback

        const { data, error } = await supabase.auth.signUp({
          email: emailClean,
          password,
          options: {
            emailRedirectTo,
            data: {
              birthday, // stored in auth.user_metadata (optional)
            },
          },
        });

        if (error) throw error;

        // IMPORTANT:
        // ✅ Do NOT insert into public.users here.
        // Your DB trigger handle_new_user() already creates the row on auth.users insert.

        // If confirmations are ON, session will be null and user must verify email.
        if (!data.session) {
          setShowVerification(true);
          Alert.alert(
            'Verification Required',
            'Please check your email and click the verification link to complete registration.',
            [{ text: 'OK', onPress: () => setIsLogin(true) }]
          );
          return;
        }

        // If confirmations are OFF, user is signed in immediately.
        const userId = data.user?.id;
        if (userId) {
          await savePushToken(userId);
        }

        onAuthSuccess();
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const emailClean = email.trim().toLowerCase();
    if (!emailClean) {
      Alert.alert('Error', 'Please enter your email address.');
      return;
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(emailClean, {
        redirectTo: 'canvascove://reset_password',
      });
      if (error) throw error;

      Alert.alert('Reset Link Sent', 'Check your email for the password reset link.');
    } catch (err: any) {
      console.error('Forgot password error:', err);
      Alert.alert('Error', err?.message || 'Failed to send password reset link.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}
    >
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={true}
      >
        <Image
          source={require('../assets/images/login-icon.png')}
          style={styles.logo}
          resizeMode="contain"
        />

        <Text style={styles.title}>{isLogin ? 'Login' : 'Create Account'}</Text>

        {isLogin && (
          <TouchableOpacity
            style={[
              styles.button,
              {
                backgroundColor: '#8d8d8d34',
                marginBottom: 15,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
            onPress={handleGoogleAuth}
            disabled={loading}
          >
            <Image
              source={require('assets/images/google-logo.png')}
              style={{ width: 25, height: 25, marginRight: 10 }}
              resizeMode="contain"
            />
            <Text style={[styles.buttonText, { color: '#fff' }]}>Log in with Google</Text>
          </TouchableOpacity>
        )}

        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#888"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        {/* Password with eye toggle */}
        <View style={styles.passwordWrap}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Password (min 8 characters)"
            placeholderTextColor="#888"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
          />
          <TouchableOpacity
            onPress={() => setShowPassword((v) => !v)}
            style={styles.eyeBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <AntDesign name={showPassword ? 'eye' : 'eye-with-line'} size={20} color="#bbb" />
          </TouchableOpacity>
        </View>

        {isLogin && (
          <TouchableOpacity onPress={handleForgotPassword} style={{ marginBottom: 15 }}>
            <Text style={{ color: '#FF6B6B', textAlign: 'right', fontSize: 14 }}>
              Forgot Password?
            </Text>
          </TouchableOpacity>
        )}

        {!isLogin && (
          <TextInput
            style={styles.input}
            placeholder="Birthday (MM/DD/YYYY)"
            placeholderTextColor="#888"
            value={birthday}
            onChangeText={(t) => setBirthday(formatBirthday(t))}
            keyboardType="number-pad"
            maxLength={10}
          />
        )}

        {!isLogin && (
          <TouchableOpacity
            style={[
              styles.button,
              {
                backgroundColor: '#8d8d8d34',
                marginBottom: 15,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
            onPress={handleGoogleAuth}
            disabled={loading}
          >
            <Image
              source={require('assets/images/google-logo.png')}
              style={{ width: 25, height: 25, marginRight: 10 }}
              resizeMode="contain"
            />
            <Text style={[styles.buttonText, { color: '#fff' }]}>Log in with Google</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleAuth}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Loading...' : isLogin ? 'Login' : 'Sign Up'}
          </Text>
        </TouchableOpacity>

        {showVerification && (
          <TouchableOpacity style={[styles.button, styles.secondaryButton]} disabled={loading}>
            <Text style={styles.buttonText}>Check your email to verify</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => {
            setIsLogin(!isLogin);
            setShowVerification(false);
          }}
        >
          <Text style={styles.switchText}>
            {isLogin ? "Don't have an account? Sign Up" : 'Already have an account? Login'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-start', padding: 20, backgroundColor: '#000' },
  logo: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignSelf: 'center',
    marginBottom: 30,
    marginTop: 100,
  },
  title: { fontSize: 32, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 40 },
  input: {
    backgroundColor: '#1a1a1a',
    color: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
    fontSize: 16,
  },
  button: { backgroundColor: '#FF6B6B', padding: 15, borderRadius: 10, marginTop: 10 },
  secondaryButton: { backgroundColor: '#333' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', textAlign: 'center', fontSize: 18, fontWeight: 'bold' },
  switchText: { color: '#FF6B6B', textAlign: 'center', marginTop: 20, fontSize: 16 },

  passwordWrap: { position: 'relative', marginBottom: 15 },
  passwordInput: {
    backgroundColor: '#1a1a1a',
    color: '#fff',
    padding: 15,
    paddingRight: 48,
    borderRadius: 10,
    fontSize: 16,
  },
  eyeBtn: { position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' },
});
