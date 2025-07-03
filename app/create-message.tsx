export const options = {
  href: null, // Hides from tab bar
};
import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@components/ThemeSettings';

interface User {
  id: string;
  name: string;
  avatar_url?: string;
}

export default function CreateMessageScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [searchText, setSearchText] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  const fetchCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user?.id || null);
  };

  const searchUsers = async (query: string) => {
    setSearchText(query);
    if (!query) return setUsers([]);

    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, avatar_url')
      .ilike('name', `%${query}%`)
      .neq('id', currentUserId);

    if (error) console.error('User search error:', error);
    else setUsers(data || []);
  };

  const toggleUser = (user: User) => {
    setSelectedUsers((prev) => {
      const exists = prev.find((u) => u.id === user.id);
      return exists ? prev.filter((u) => u.id !== user.id) : [...prev, user];
    });
  };

  const createConversation = async () => {
    if (!currentUserId || selectedUsers.length === 0) return;
    const isGroup = selectedUsers.length > 1;
    const titleToUse = isGroup ? title.trim() : null;

    setLoading(true);
    const { data, error } = await supabase
      .from('conversations')
      .insert({ is_group: isGroup, title: titleToUse })
      .select()
      .single();

    if (error || !data) {
      console.error('Create conversation error:', error);
      Alert.alert('Error creating conversation');
      setLoading(false);
      return;
    }

    const participants = [currentUserId, ...selectedUsers.map((u) => u.id)].map((uid) => ({
      conversation_id: data.id,
      user_id: uid,
    }));

    const { error: participantError } = await supabase.from('conversation_participants').insert(participants);
    if (participantError) {
      console.error('Participant insert error:', participantError);
      Alert.alert('Error adding participants');
    } else {
      router.replace(`/conversation?id=${data.id}`);
    }

    setLoading(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}> 
      {selectedUsers.length > 1 && (
        <TextInput
          placeholder="Group Title"
          value={title}
          onChangeText={setTitle}
          style={[styles.input, { color: colors.text }]}
          placeholderTextColor="#888"
        />
      )}

      <TextInput
        placeholder="Search users..."
        value={searchText}
        onChangeText={searchUsers}
        style={[styles.input, { color: colors.text }]}
        placeholderTextColor="#888"
      />

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.userItem, selectedUsers.some((u) => u.id === item.id) && styles.selectedItem]}
              onPress={() => toggleUser(item)}
            >
              <Text style={{ color: colors.text }}>{item.name}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      <TouchableOpacity
        onPress={createConversation}
        style={[styles.createButton, { backgroundColor: colors.primary }]}
        disabled={selectedUsers.length === 0 || loading}
      >
        <Ionicons name="chatbox-ellipses-outline" size={20} color="#fff" />
        <Text style={{ color: '#fff', marginLeft: 8 }}>Start Chat</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  input: {
    backgroundColor: '#eee',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  userItem: {
    padding: 12,
    backgroundColor: '#ddd',
    borderRadius: 8,
    marginBottom: 8,
  },
  selectedItem: {
    backgroundColor: '#4a90e2',
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    paddingVertical: 12,
    borderRadius: 20,
  },
});
