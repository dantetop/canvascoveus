import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, RefreshControl, Text } from 'react-native';
import { supabase } from '@/app/lib/supabase';
import { useTheme } from '@/components/ThemeSettings';
import ArtCard from '@/components/ArtCard';
import AuthGuard from '@/components/AuthGuard';

interface Artwork {
  id: string;
  title: string;
  description: string;
  image_url: string;
  user_id: string;
  likes_count: number;
  created_at: string;
  users: {
    username: string;
    avatar_url?: string;
  };
}

export default function HomePage() {
  const { colors } = useTheme();
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchArtworks();
  }, []);

  const fetchArtworks = async () => {
    try {
      const { data, error } = await supabase
        .from('artworks')
        .select(`
          *,
          users!artworks_user_id_fkey(username, avatar_url)
        `)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      setArtworks(data || []);
    } catch (error) {
      console.error('Error fetching artworks:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchArtworks();
  };

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScrollView 
          style={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.title, { color: colors.text }]}>Artful Social Hub</Text>
          
          {loading ? (
            <View style={styles.loadingContainer}>
              <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading artworks...</Text>
            </View>
          ) : artworks.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.text }]}>No artworks found</Text>
              <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Be the first to share your art!</Text>
            </View>
          ) : (
            artworks.map((artwork) => (
              <ArtCard
                key={artwork.id}
                id={artwork.id}
                image={artwork.image_url || `https://picsum.photos/400/400?random=${artwork.id}`}
                title={artwork.title}
                artist={artwork.users?.username || 'Unknown Artist'}
                artistId={artwork.user_id}
                artistAvatar={artwork.users?.avatar_url}
                likes={artwork.likes_count || 0}
                description={artwork.description}
              />
            ))
          )}
        </ScrollView>
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
  },
  loadingText: {
    fontSize: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: 'center',
  },
});