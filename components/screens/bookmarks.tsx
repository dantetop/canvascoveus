import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from 'lib/supabase';
import ArtCard from '@components/ArtCard';
import { useTheme } from '@components/ThemeSettings';

export default function BookmarksScreen() {
  const [bookmarkedPosts, setBookmarkedPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { colors } = useTheme();

  useEffect(() => {
    fetchBookmarks();
  }, []);

  const fetchBookmarks = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('bookmarks')
      .select(`
        id,
        post_id,
        created_at,
        artworks (
          id,
          title,
          image_url,
          user_id,
          description,
          users (
            username,
            avatar_url
          )
        )
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching bookmarks:', error);
    } else {
      setBookmarkedPosts(data);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!bookmarkedPosts.length) {
    return (
      <View style={styles.loader}>
        <Text style={styles.emptyText}>No bookmarks yet.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={bookmarkedPosts}
      keyExtractor={(item, index) => `${item?.post_id || item?.id || index}`}
      renderItem={({ item }) => {
        if (!item?.artworks || !item.artworks.id) {
          console.warn('Bookmark has no artwork:', item);
          return null;
        }
        return <ArtCard artwork={item.artworks} />;
      }}
      contentContainerStyle={styles.listContainer}
    />
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    color: '#999',
    fontSize: 16,
  },
  listContainer: {
    padding: 16,
  },
});
