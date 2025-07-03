import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@components/ThemeSettings';

interface Conversation {
  id: string;
  is_group: boolean;
  title?: string;
  last_message?: string;
  updated_at: string;
  participants: {
    id: string;
    name: string;
    avatar_url?: string;
  }[];
}


import { TextInput } from 'react-native';

export default function MessagesScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);

  const { colors } = useTheme();
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  
useEffect(() => {
  if (searchQuery.length > 1) {
    const searchUsers = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, avatar_url')
        .ilike('name', `%${searchQuery}%`);

      if (!error) setSearchResults(data || []);
    };
    searchUsers();
  } else {
    setSearchResults([]);
  }

    fetchConversations();

    const channel = supabase
      .channel('messages-thread')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        fetchConversations();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchConversations = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('get_user_conversations');
    if (error) console.error('Fetch error:', error);
    else setConversations(data || []);
    setLoading(false);
  };

  const openConversation = (id: string) => {
    router.push(`/conversation?id=${id}`);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}> 
      <Text style={[styles.header, { color: colors.text }]}>Messages</Text>

      <TextInput
        style={{
          backgroundColor: colors.card,
          color: colors.text,
          borderRadius: 10,
          padding: 8,
          marginBottom: 10,
        }}
        placeholder="Search users..."
        placeholderTextColor={colors.textSecondary}
        onChangeText={setSearchQuery}
        value={searchQuery}
      />
      {searchResults.length > 0 ? (
        <FlatList
          data={searchResults}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => router.push(`/create-message?to=${item.id}`)}
            >
              <Text style={[styles.title, { color: colors.text }]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          )}
        />
      ) : loading ? (

        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => openConversation(item.id)}>
              <Text style={[styles.title, { color: colors.text }]}> 
                {item.is_group ? item.title : item.participants.map(p => p.name).join(', ')}
              </Text>
              <Text style={styles.subtitle}>{item.last_message}</Text>
              <Text style={styles.time}>{new Date(item.updated_at).toLocaleString()}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={() => router.push('/create-message')}
      >
        <Ionicons name="create" size={24} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  card: {
    padding: 12,
    marginBottom: 10,
    borderRadius: 10,
    elevation: 1,
    backgroundColor: '#eee',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 4,
    color: '#666',
  },
  time: {
    fontSize: 12,
    color: '#aaa',
    marginTop: 2,
  },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});
