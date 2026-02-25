import React, { useState, useEffect } from 'react';
import { View, Button, Alert, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from 'lib/supabase';
import dayjs from 'dayjs';
import { useTheme } from 'components/ThemeSettings';

export default function BoostArtworks() {
  const [loading, setLoading] = useState(false);
  const [boostsRemaining, setBoostsRemaining] = useState<number | null>(null);
  const [boostExpiresAt, setBoostExpiresAt] = useState<string | null>(null);
  const { colors } = useTheme();

  useEffect(() => {
    fetchUserData();
  }, []);

  // Fetch user info and handle boost expiration
  async function fetchUserData() {
    const { data: authData } = await supabase.auth.getSession();
    if (!authData?.session) return;

    const userId = authData.session.user.id;
    const { data, error } = await supabase
      .from('users')
      .select('boosts_remaining, boost_expires_at')
      .eq('id', userId)
      .single();

    if (!error && data) {
      const now = dayjs();
      const boostExpired = data.boost_expires_at ? now.isAfter(dayjs(data.boost_expires_at)) : true;

      if (boostExpired && data.boost_expires_at) {
        // Reset expired boost
        await supabase
          .from('users')
          .update({ boost_expires_at: null })
          .eq('id', userId);
        setBoostExpiresAt(null);
      } else {
        setBoostExpiresAt(data.boost_expires_at);
      }

      setBoostsRemaining(data.boosts_remaining);
    }
  }

  async function handleBoost() {
    if (boostsRemaining === null) {
      Alert.alert('Error', 'Could not fetch your boost count.');
      return;
    }

    if (boostsRemaining <= 0) {
      Alert.alert(
        'No Free Boosts Left',
        'You have used all free boosts. Consider purchasing more!'
      );
      return;
    }

    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        Alert.alert('Error', 'User not authenticated');
        setLoading(false);
        return;
      }

      const res = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/boost-artworks',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      const result = await res.json();

      if (!res.ok) {
        Alert.alert('Error', result.message || 'Failed to activate boost.');
      } else {
        await fetchUserData(); // refresh boost count and expiration
        Alert.alert('Boost Activated', 'Your artworks are now boosted for 24 hours!');
      }
    } catch (error) {
      Alert.alert('Error', 'Something went wrong while activating boost.');
      console.error('Boost error:', error);
    }
    setLoading(false);
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.boostCount, { color: colors.text }]}>
        Boosts Remaining: {boostsRemaining ?? '...'}
      </Text>

      {boostExpiresAt && (
        <Text style={[styles.boostActive, { color: colors.primary }]}>
          Boost Active — Expires {dayjs(boostExpiresAt).format('MMM D, h:mm A')}
        </Text>
      )}

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <View style={styles.buttonWrapper}>
          <Button
            title="Boost Artworks"
            onPress={handleBoost}
            disabled={boostsRemaining !== null && boostsRemaining <= 0}
            color={colors.primary as string}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boostCount: {
    marginBottom: 10,
    fontSize: 16,
  },
  boostActive: {
    marginBottom: 10,
    fontWeight: 'bold',
  },
  buttonWrapper: {
    marginTop: 10,
    width: 200,
  },
});
