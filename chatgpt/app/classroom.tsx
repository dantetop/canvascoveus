import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';

interface LiveSession {
  id: string;
  title: string;
  thumbnail_url: string;
  created_at: string;
  users?: {
    username: string;
  };
}

export default function ExploreLiveTab() {
  const [loading, setLoading] = useState(true);
  const [liveSessions, setLiveSessions] = useState<LiveSession[]>([]);
  const router = useRouter();

  useEffect(() => {
    fetchLiveSessions();
    const interval = setInterval(fetchLiveSessions, 10000); // refresh every 10 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchLiveSessions = async () => {
    const { data, error } = await supabase
      .from('classroom_sessions')
      .select('id, title, thumbnail_url, instructor_id, created_at, users!classroom_sessions_instructor_id_fkey(username)')
      .eq('is_live', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching live sessions:', error);
    } else {
      setLiveSessions(data || []);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.loadingText}>Loading Live Sessions...</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={liveSessions}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.card}
          onPress={() => router.push(`/classroom/${item.id}`)}
        >
          {item.thumbnail_url && (
            <Image source={{ uri: item.thumbnail_url }} style={styles.thumbnail} />
          )}
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.instructor}>by {item.users?.username ? item.users.username : "Unknown"}</Text>
          <Text style={styles.liveBadge}>LIVE</Text>
        </TouchableOpacity>
      )}
      contentContainerStyle={styles.listContent}
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  loadingText: {
    marginTop: 10,
    color: '#fff',
    fontSize: 16,
  },
  listContent: {
    padding: 10,
    backgroundColor: '#000',
  },
  card: {
    backgroundColor: '#1e1e1e',
    borderRadius: 10,
    padding: 15,
    marginBottom: 10,
  },
  thumbnail: {
    width: '100%',
    height: 180,
    borderRadius: 10,
    marginBottom: 10,
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  instructor: {
    color: '#ccc',
    fontSize: 14,
    marginTop: 4,
  },
  liveBadge: {
    marginTop: 5,
    color: 'red',
    fontWeight: 'bold',
  },
});