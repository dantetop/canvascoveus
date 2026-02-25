import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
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

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    console.error('User not authenticated:', userError?.message);
    setLoading(false);
    return;
  }

  const { data, error } = await supabase
    .from('bookmarks')
    .select(`
  *,
  artworks:post_id (
    id,
    title,
    media_url,
    media_urls,
    media_types,
    type,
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
    console.error('Error fetching bookmarks:', error.message);
    setLoading(false);
    return;
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

  const updatedData = (data || []).map((bookmark) => {
  const artwork = bookmark.artworks;
  if (!artwork) return bookmark;

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

  // Normalize media_urls directly
  const multiMedia = artwork.media_urls || [];

  const normalizedMediaUrls = multiMedia.map((path: string) =>
    path.startsWith("http")
      ? path
      : `${supabaseUrl}/storage/v1/object/public/artworks/${path}`
  );

  // Normalize single media_url if exists
  let singleMediaUrl = artwork.media_url;

  if (singleMediaUrl && !singleMediaUrl.startsWith("http")) {
    singleMediaUrl =
      `${supabaseUrl}/storage/v1/object/public/artworks/${singleMediaUrl}`;
  }

  return {
    ...bookmark,
    artworks: {
      ...artwork,
      media_urls: normalizedMediaUrls, // ← overwrite original
      media_url: singleMediaUrl,
    },
  };
});

  setBookmarkedPosts(updatedData);
  setLoading(false);
};

  const renderBookmark = ({ item }: { item: any }) => {
    const artwork = item.artworks;
 console.log("BOOKMARK ARTWORK:", artwork);
     if (!artwork || !artwork.id) {
      console.warn('Invalid bookmark entry:', item);
      return null;
    }

    return <ArtCard artwork={artwork} />;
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
      renderItem={renderBookmark}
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
