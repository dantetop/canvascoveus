import React, { useState, useEffect } from 'react';
import { View, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { supabase } from '@/lib/supabase';
import ArtCard from '@components/ArtCard';

interface Post {
  id: string;
  image_url: string;
  caption: string;
  user_id: string;
  created_at: string;
  users: {
    username: string;
    avatar_url?: string;
  };
  likes_count: number;
  comments_count: number;
}

export default function HomeScreen() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPosts();
  }, []);

  const fetchPosts = async () => {
    const { data, error } = await supabase
      .from('posts')
      .select(`id, image_url, caption, user_id, created_at, likes_count, comments_count, users ( username, avatar_url )`)
      .order('created_at', { ascending: false });

    if (!error && data) setPosts(data);
    setLoading(false);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#4a90e2" />
      </View>
    );
  }

  return (
    <FlatList
      data={posts}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <ArtCard
          id={item.id}
          imageUrl={item.image_url}
          caption={item.caption}
          userId={item.user_id}
          username={item.users?.username || 'Unknown'}
          avatarUrl={item.users?.avatar_url}
          createdAt={item.created_at}
          likesCount={item.likes_count}
          commentsCount={item.comments_count}
        />
      )}
      contentContainerStyle={styles.feedContainer}
    />
  );
}

const styles = StyleSheet.create({
  feedContainer: {
    paddingVertical: 12,
    paddingBottom: 80,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
});
