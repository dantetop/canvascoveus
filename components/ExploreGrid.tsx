import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { supabase } from 'lib/supabase';
import ArtCard from '@components/ArtCard';
import AuthGuard from '@components/AuthGuard';
import { useTheme } from '@components/ThemeSettings';
import { useRouter } from 'expo-router';
import { Room, ParticipantView, useParticipants } from 'livekit-react-native';

const tabs = ['All', 'Posts', 'Reels', 'Live'];

export default function Explore() {
  const { colors } = useTheme();
  const router = useRouter();
  const [selectedTab, setSelectedTab] = useState('All');
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    setRefreshing(true);
    let query;

    switch (selectedTab) {
      case 'Posts':
        query = supabase
          .from('artworks')
          .select('*, users:profiles(username, avatar_url, is_pro)')
          .eq('is_story', false)
          .order('created_at', { ascending: false });
        break;

      case 'Reels':
        query = supabase
          .from('artworks')
          .select('*, users:profiles(username, avatar_url)')
          .eq('is_story', true)
          .order('created_at', { ascending: false });
        break;

      case 'Live':
        query = supabase
          .from('live_sessions')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false });
        break;

      default:
        query = supabase
          .from('artworks')
          .select('*, users:profiles(username, avatar_url, is_pro)')
          .order('created_at', { ascending: false });
        break;
    }

    const { data, error } = await query;
    if (error) {
      console.error('Explore fetch error:', error.message);
      setData([]);
    } else {
      setData(data || []);
    }
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    fetchData();
  }, [selectedTab]);

  const renderTabs = () => (
    <View style={styles.tabsRowFixed}>
      {tabs.map((tab) => (
        <TouchableOpacity
          key={tab}
          style={[styles.tabButton, selectedTab === tab && styles.tabSelected]}
          onPress={() => setSelectedTab(tab)}
        >
          <Text style={[styles.tabText, selectedTab === tab && styles.tabTextSelected]}>
            {tab}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderItem = ({ item }: any) => {
    if (selectedTab === 'Live') {
      const [token, setToken] = useState<string | null>(null);

      useEffect(() => {
        const getToken = async () => {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!session) return;

          const res = await fetch(
            'https://canvascove-g1s8y71sd-dante-ts-projects.vercel.app/api/livekit',
            {
              method: 'POST',
              body: JSON.stringify({
                roomName: item.room_name,
                userId: session.user.id,
              }),
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              },
            }
          );

          const raw = await res.text();
          if (res.ok) {
            const { token } = JSON.parse(raw);
            setToken(token);
          }
        };

        getToken();
      }, []);

      return (
  <TouchableOpacity onPress={() => router.push(`/live/${item.room_name}`)} activeOpacity={0.9}>
    <View style={styles.liveCard}>
      <Text style={styles.liveTitle}>{item.title}</Text>
      <Text style={styles.liveSub}>
        {item.is_paid ? 'Paid' : 'Free'} - {item.duration_minutes} min
      </Text>

      {token ? (
        <Room
          token={token}
          serverUrl="wss://canvas-cove-gp9yfxen.livekit.cloud"
          options={{ adaptiveStream: true, dynacast: true }}
          style={{ height: 280, marginTop: 12, borderRadius: 10, overflow: 'hidden' }}
        >
          <LiveStreamViewer />
        </Room>
      ) : (
        <Text style={{ color: '#999', marginTop: 10 }}>Loading stream...</Text>
      )}
    </View>
  </TouchableOpacity>
);


    return <ArtCard artwork={item} />;
  };

  return (
    <AuthGuard>
      {renderTabs()}
      <FlatList
        data={data}
        keyExtractor={(item) => item.id?.toString() ?? Math.random().toString()}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 64, paddingHorizontal: 16 }}
        style={{ flex: 1, backgroundColor: colors.background }}
        ListEmptyComponent={
          <Text style={{ color: colors.text, padding: 16 }}>No posts yet.</Text>
        }
        refreshing={refreshing}
        onRefresh={fetchData}
      />
    </AuthGuard>
  );
}

function LiveStreamViewer() {
  const participants = useParticipants();
  const remote = participants.filter((p) => !p.isLocal);

  if (remote.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#111',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Text style={{ color: '#888' }}>Waiting for streamer…</Text>
      </View>
    );
  }

  return <ParticipantView participant={remote[0]} style={{ flex: 1 }} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  tabsRowFixed: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 6,
    paddingTop: 4,
    paddingBottom: 4,
    backgroundColor: '#1a1a1a',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  tabButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tabSelected: {
    backgroundColor: '#FF6B6B',
  },
  tabText: {
    color: '#ccc',
    fontSize: 13,
    fontWeight: 'bold',
  },
  tabTextSelected: {
    color: '#fff',
  },
  liveCard: {
    backgroundColor: '#2a2a2a',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  liveTitle: {
    fontSize: 18,
    color: '#fff',
    fontWeight: 'bold',
  },
  liveSub: {
    fontSize: 14,
    color: '#ccc',
    marginTop: 4,
  },
});
