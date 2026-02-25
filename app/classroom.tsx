import React, { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import LiveThumbnail from '@components/LiveThumbnail';
import { useFocusEffect } from '@react-navigation/native';

interface ClassroomSession {
  id: string;
  room_name: string;
  title: string;
  instructor_id: string;
  description: string;
  is_live: boolean;
  is_active: boolean;
  viewer_count: number;
  thumbnail_url: string;
  created_at: string;
  host_id: string;
  host_uid: number;
  item: string
  users?: {
    username: string;
    avatar_url?: string;

  };
}

export default function ClassroomPage() {
  const [refreshing, setRefreshing] = useState(false);
  const { colors } = useTheme();
  const router = useRouter();
  const [selectedTab, setSelectedTab] = useState('live');
  const [items, setItems] = useState<ClassroomSession[]>([]);

  useFocusEffect(
  React.useCallback(() => {
    if (selectedTab === 'live') {
      loadItems();
    }
  }, [selectedTab])
);

  useEffect(() => {
    if (selectedTab === 'live') loadItems();
  }, [selectedTab]);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await loadItems();
    } catch (err) {
      console.error('Refresh error:', err);
    } finally {
      setRefreshing(false);
    }
  };

  const loadItems = async (): Promise<void> => {
  try {
    const { data, error } = await supabase
      .from('live_rooms')
    .select(`
    room_name,
    title,
    host_id,
    host_uid,
    is_paid,
    duration_minutes,
    created_at,
    users:host_id (
      username,
      avatar_url
    )
  `)
    .eq('is_active', true)
    .neq('room_name', 'temp')       // ✅ add
    .not('host_uid', 'is', null) 
    .order('created_at', { ascending: false })
    .gt('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());

    if (error) throw error;

    setItems(data || []);
  } catch (error) {
    console.error('Error loading sessions:', error);
    Alert.alert('Error', 'Failed to load classroom sessions');
  }
};


  const renderItem = (item: any) => (
    <TouchableOpacity
  onPress={() => router.push(`/classroom/${item.room_name}`)}
  style={{
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: 'transparent',
    marginBottom: 12,
  }}
>
  <LiveThumbnail
    roomName={item.room_name}
    hostUid={item.host_uid}
    avatar={item.users?.avatar_url}
  />

  <View style={{ marginLeft: 12, flex: 1 }}>
    <Text style={{ color: colors.text, fontSize: 14, fontWeight: 'bold' }} numberOfLines={1}>
      {item.title || 'Untitled Stream'}
    </Text>
    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
      {item.is_paid ? 'Paid' : 'Free'} – {item.duration_minutes} min
    </Text>
  </View>
</TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Live Classrooms</Text>

      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[
            styles.tab,
            { backgroundColor: colors.surface },
            selectedTab === 'live' && { backgroundColor: colors.primary },
          ]}
          onPress={() => setSelectedTab('live')}
        >
          <Text
            style={[
              styles.tabText,
              { color: colors.textSecondary },
              selectedTab === 'live' && { color: colors.background },
            ]}
          >
            🔴 Live Now
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tab,
            { backgroundColor: colors.surface },
            selectedTab === 'upcoming' && { backgroundColor: colors.primary },
          ]}
          onPress={() => setSelectedTab('upcoming')}
        >
          <Text
            style={[
              styles.tabText,
              { color: colors.textSecondary },
              selectedTab === 'upcoming' && { color: colors.background },
            ]}
          >
            📅  Recorded
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => renderItem(item)}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        contentContainerStyle={styles.streamsContainer}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="videocam-outline" size={64} color={colors.textSecondary} />
            <Text style={[styles.emptyText, { color: colors.text }]}>
              {selectedTab === 'live' ? 'No live sessions' : 'No recorded sessions'}
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>
              {selectedTab === 'live'
                ? 'Start a live stream from the create tab!'
                : 'Check back later for recordings'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  tabContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 25,
    marginHorizontal: 5,
  },
  tabText: {
    fontWeight: '600',
  },
  streamsContainer: {
    paddingHorizontal: 20,
  },
  streamCard: {
    marginBottom: 20,
    borderRadius: 15,
    overflow: 'hidden',
  },
  thumbnailContainer: {
    position: 'relative',
  },
  liveIndicator: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#FF0000',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  liveText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  viewerCount: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  viewerText: {
    color: '#fff',
    fontSize: 12,
    marginLeft: 4,
    fontWeight: 'bold',
  },
  streamInfo: {
    padding: 15,
  },
  streamTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  instructorName: {
    fontSize: 14,
    marginBottom: 5,
  },
  description: {
    fontSize: 12,
    lineHeight: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
});
