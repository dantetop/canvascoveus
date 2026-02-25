import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import * as Linking from 'expo-linking';

export default function SupportCreator() {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);

  // Replace with your Stripe Checkout link from Stripe Dashboard
  const STRIPE_CHECKOUT_URL = 'https://donate.stripe.com/14AdRa0pC5Nm48ee8j3VC02';

  const handleSupport = async () => {
    setLoading(true);
    try {
      const supported = await Linking.canOpenURL(STRIPE_CHECKOUT_URL);
      if (supported) {
        await Linking.openURL(STRIPE_CHECKOUT_URL);
      } else {
        alert('Cannot open Stripe checkout link.');
      }
    } catch (err) {
      console.error('Error opening Stripe link:', err);
    }
    setLoading(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>
        Support the Creator
      </Text>
      <Text style={[styles.description, { color: colors.textSecondary }]}>
         It's very difficult today to try to do something without any outside help, thats why donations to this app are so important.
        It helps to sustain the cost of a larger server for a larger userbase, it allows me to seek more outside help for research, design, security, UI upgrades and so much more.
        Your donation for support also allows me to make sure things run smoothly in the front end for you and keep the app AD-free so that you have a nicer user experience.
        Any amount helps keep the app running, and it supports the app and creator directly. Again, thank you for your support!
      </Text>

      <TouchableOpacity
        style={[styles.button, { backgroundColor: colors.primary }]}
        onPress={handleSupport}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Support Now</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 12 },
  description: { fontSize: 16, textAlign: 'center', marginBottom: 24 },
  button: { paddingVertical: 12, paddingHorizontal: 30, borderRadius: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
