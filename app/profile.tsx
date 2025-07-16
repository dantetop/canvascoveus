import React, { useEffect, useState } from 'react';
import {
  View,
  ActivityIndicator,
  StyleSheet,
  FlatList,
  Image,
  Text,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import ArtCard from '@components/ArtCard';
import AuthGuard from '@components/AuthGuard';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const [user, setUser] = useState<any>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProfileData = async () => {
    setRefreshing(true);
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) return;

    const { data: userData, error: userErr } = await supabase
      .from('profiles') // ← uses same table as index.tsx
      .select('id, username, avatar_url, bio')
      .eq('id', userId)
      .single();

    if (userData) setUser(userData);

    const { data: artworkRows, error: artErr } = await supabase
      .from('artworks')
      .select('*, users:profiles(username, avatar_url)') // ← same as index
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (artworkRows) setArtworks(artworkRows);

    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    fetchProfileData();
  }, []);

  const renderHeader = () => (
    <View style={{ alignItems: 'center', padding: 20 }}>
      <Image
        source={{
          uri: user?.avatar_url || 'https://placehold.co/100x100',
        }}
        style={{ width: 80, height: 80, borderRadius: 40 }}
      />
      <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.text }}>
        {user?.username || 'Unknown User'}
      </Text>
      <Text style={{ fontSize: 14, color: colors.textSecondary, textAlign: 'center' }}>
        {user?.bio || 'No bio available'}
      </Text>
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <FlatList
          data={artworks}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ArtCard artwork={item} />}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={{ paddingBottom: 64 }}
          refreshing={refreshing}
          onRefresh={fetchProfileData}
        />
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
