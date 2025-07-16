import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, FlatList, Text } from 'react-native';
import ArtCard from '@components/ArtCard';
import { supabase } from 'lib/supabase';
import AuthGuard from '@components/AuthGuard';
import { useTheme } from '@components/ThemeSettings';

export default function IndexScreen() {
  const { colors } = useTheme();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = async () => {
    setRefreshing(true);
    setLoading(true);

    const { data, error } = await supabase
  .from('artworks')
  .select('*, users:profiles(username, avatar_url)')
  .eq('type', 'post')
  .order('created_at', { ascending: false });

console.log(data, error);


    if (error) {
      console.error('Index fetch error:', error.message);
      setPosts([]);
    } else {
      setPosts(data || []);
    }

    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {loading ? (
          <ActivityIndicator size="large" color={colors.text} />
        ) : (
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id?.toString() ?? Math.random().toString()}
            renderItem={({ item }) => <ArtCard artwork={item} />}
            refreshing={refreshing}
            onRefresh={fetchPosts}
            ListEmptyComponent={
              <Text style={{ color: colors.text, padding: 16 }}>No posts yet.</Text>
            }
          />
        )}
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
});
