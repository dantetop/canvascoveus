import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  BackHandler,
  Platform,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import ArtCard from '@components/ArtCard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';

interface Artwork {
  id: string;
  user_id: string;
  username: string;
  title: string;
  description?: string;
}

export default function ArtworkScreen() {
  const { artwork_id, from, returnTo } = useLocalSearchParams<{
    artwork_id: string;
    from?: string;
    returnTo?: string; // ✅ NEW (preferred)
  }>();

  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [loading, setLoading] = useState(true);

  const router = useRouter();
  const navigation = useNavigation();
  const { colors } = useTheme();

  useEffect(() => {
    if (!artwork_id) return;

    const fetchArtwork = async () => {
      const { data, error } = await supabase
        .from('artworks')
        .select('*, users(username, avatar_url)')
        .eq('id', artwork_id)
        .single();

      if (error) {
        console.error('Error fetching artwork:', error);
      } else {
        setArtwork(data);
      }

      setLoading(false);
    };

    fetchArtwork();
  }, [artwork_id]);

  const goBackSmart = useCallback(() => {
    // 1) BEST: explicit return path (works 100% of the time)
    if (returnTo) {
      router.replace(returnTo as any);
      return;
    }

    // 2) Back-compat with your existing param
    if (from === 'notifications') {
      router.replace('/notifications' as any);
      return;
    }

    // 3) Normal back if stack exists
    if (navigation.canGoBack()) {
      router.back();
      return;
    }

    // 4) Fallback
    router.replace('/explore' as any);
  }, [returnTo, from, router, navigation]);

  // ✅ Android hardware back uses the same logic
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackSmart();
      return true;
    });
    return () => sub.remove();
  }, [goBackSmart]);

  // open the snap Reels viewer starting at this artwork
  const openReels = () => {
    if (!artwork_id) return;
    const fromParam = from ? `&from=${encodeURIComponent(from)}` : '';
    router.push(
      (`/reels?startId=${encodeURIComponent(String(artwork_id))}&source=artwork${fromParam}`) as any
    );
  };

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!artwork) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <TouchableOpacity onPress={goBackSmart} style={styles.backButton}>
          <Ionicons name="arrow-back" size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={{ color: colors.text }}>Artwork not found</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header row */}
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={goBackSmart} style={styles.backButton}>
          <Ionicons name="arrow-back" size={28} color={colors.text} />
        </TouchableOpacity>

        {/* reels button */}
        <TouchableOpacity
          onPress={openReels}
          style={[styles.reelsBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
          activeOpacity={0.85}
        >
          <Ionicons name="play" size={16} color={colors.text} />
          <Text style={{ color: colors.text, fontWeight: '700', marginLeft: 6, fontSize: 13 }}>
            Reels
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <ArtCard artwork={artwork} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backButton: { flexDirection: 'row', alignItems: 'center' },
  reelsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
});