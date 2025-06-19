import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import { useTheme } from '@/components/ThemeSettings';

interface ClassroomSession {
  id: string;
  title: string;
  instructor_id: string;
  description: string;
  is_live: boolean;
  viewer_count: number;
  thumbnail_url: string;
  created_at: string;
  users?: {
    username: string;
  };
}

export default function ClassroomPage() {
  const { colors } = useTheme();
  const [selectedTab, setSelectedTab] = useState('live');
  const [sessions, setSessions] = useState<ClassroomSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSessions();
  }, [selectedTab]);

  const loadSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('classroom_sessions')
        .select(`
          *,
          users!classroom_sessions_instructor_id_fkey(username)
        `)
        .eq('is_live', selectedTab === 'live')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSessions(data || []);
    } catch (error) {
      console.error('Error loading sessions:', error);
      Alert.alert('Error', 'Failed to load classroom sessions');
    } finally {
      setLoading(false);
    }
  };

  const joinSession = async (sessionId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Please login to join sessions');
        return;
      }

      const session = sessions.find(s => s.id === sessionId);
      const newViewerCount = (session?.viewer_count || 0) + 1;
      
      const { error } = await supabase
        .from('classroom_sessions')
        .update({ viewer_count: newViewerCount })
        .eq('id', sessionId);

      if (error) throw error;
      
      setSessions(prevSessions => 
        prevSessions.map(s => 
          s.id === sessionId ? { ...s, viewer_count: newViewerCount } : s
        )
      );
      
      Alert.alert('Success', 'Joined live classroom session!');
    } catch (error) {
      console.error('Error joining session:', error);
      Alert.alert('Error', 'Failed to join session');
    }
  };

  const renderSession = (session: ClassroomSession) => (
    <TouchableOpacity 
      key={session.id} 
      style={[styles.streamCard, { backgroundColor: colors.surface }]}
      onPress={() => joinSession(session.id)}
    >
      <View style={styles.thumbnailContainer}>
        <Image 
          source={{ 
            uri: session.thumbnail_url || 'https://picsum.photos/300/200?live=' + session.id 
          }} 
          style={styles.thumbnail} 
        />
        {session.is_live && (
          <View style={styles.liveIndicator}>
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        )}
        <View style={styles.viewerCount}>
          <Ionicons name="eye" size={14} color="#fff" />
          <Text style={styles.viewerText}>{session.viewer_count}</Text>
        </View>
      </View>
      <View style={styles.streamInfo}>
        <Text style={[styles.streamTitle, { color: colors.text }]}>{session.title}</Text>
        <Text style={[styles.instructorName, { color: colors.primary }]}>
          by {session.users?.username || 'Unknown'}
        </Text>
        {session.description && (
          <Text style={[styles.description, { color: colors.textSecondary }]} numberOfLines={2}>
            {session.description}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text }]}>Live Classroom</Text>
        <View style={styles.loadingContainer}>
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading sessions...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Live Classroom</Text>

      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[
            styles.tab,
            { backgroundColor: colors.surface },
            selectedTab === 'live' && { backgroundColor: colors.primary }
          ]}
          onPress={() => setSelectedTab('live')}
        >
          <Text style={[
            styles.tabText,
            { color: colors.textSecondary },
            selectedTab === 'live' && { color: colors.background }
          ]}>
            🔴 Live Now
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tab,
            { backgroundColor: colors.surface },
            selectedTab === 'upcoming' && { backgroundColor: colors.primary }
          ]}
          onPress={() => setSelectedTab('upcoming')}
        >
          <Text style={[
            styles.tabText,
            { color: colors.textSecondary },
            selectedTab === 'upcoming' && { color: colors.background }
          ]}>
            📅 Recorded
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.streamsContainer}>
          {sessions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="videocam-outline" size={64} color={colors.textSecondary} />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                {selectedTab === 'live' ? 'No live sessions' : 'No recorded sessions'}
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>
                {selectedTab === 'live' ? 'Start a live stream from the create tab!' : 'Check back later for recordings'}
              </Text>
            </View>
          ) : (
            sessions.map(renderSession)
          )}
        </View>
      </ScrollView>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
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
  content: {
    flex: 1,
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
  thumbnail: {
    width: '100%',
    height: 180,
    resizeMode: 'cover',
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
});