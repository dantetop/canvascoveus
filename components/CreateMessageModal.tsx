import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import { useRouter } from 'expo-router';

interface User {
  id: string;
  username: string;
  avatar_url?: string;
}

interface CreateMessageModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function CreateMessageModal({ visible, onClose }: CreateMessageModalProps) {
  const [searchText, setSearchText] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (visible) {
      fetchCurrentUser();
      setSearchText('');
      setUsers([]);
    }
  }, [visible]);

  const fetchCurrentUser = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);
      }
    } catch (error) {
      console.error('Error fetching user:', error);
    }
  };

  const searchUsers = async (query: string) => {
    if (!query.trim() || !currentUserId) {
      setUsers([]);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, username, avatar_url')
        .ilike('username', `%${query}%`)
        .neq('id', currentUserId)
        .limit(10);

      if (error) {
        console.error('Error searching users:', error);
        return;
      }

      setUsers(data || []);
    } catch (error) {
      console.error('Error searching users:', error);
    } finally {
      setLoading(false);
    }
  };

  const startConversation = async (userId: string, username: string) => {
    if (!currentUserId) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    
    try {
      console.log('Starting conversation with:', username);
      const session = await supabase.auth.getSession();
      
      if (!session.data.session?.access_token) {
        Alert.alert('Error', 'Authentication required');
        return;
      }

      const response = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/5ef9cb38-5489-44b6-b614-094d77d4de7b',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.data.session.access_token}`
          },
          body: JSON.stringify({
            userId1: currentUserId,
            userId2: userId
          })
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error('HTTP error:', response.status, errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      console.log('Conversation result:', result);
      
      if (result.conversationId) {
        onClose();
        router.push(`/conversation?id=${result.conversationId}&name=${encodeURIComponent(username)}`);
      } else {
        Alert.alert('Error', 'Failed to create conversation');
      }
    } catch (error) {
      console.error('Error starting conversation:', error);
      Alert.alert('Error', 'Failed to start conversation. Please try again.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>New Message</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#666" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search for users..."
            placeholderTextColor="#666"
            value={searchText}
            onChangeText={(text) => {
              setSearchText(text);
              searchUsers(text);
            }}
            autoFocus
          />
        </View>

        <ScrollView style={styles.usersList}>
          {loading ? (
            <Text style={styles.loadingText}>Searching...</Text>
          ) : searchText && users.length === 0 ? (
            <Text style={styles.emptyText}>No users found</Text>
          ) : (
            users.map((user) => (
              <TouchableOpacity 
                key={user.id} 
                style={styles.userItem}
                onPress={() => {
                  console.log('User tapped:', user.username);
                  startConversation(user.id, user.username);
                }}
                activeOpacity={0.7}
              >
                <View style={styles.avatarContainer}>
                  <Text style={styles.avatar}>👤</Text>
                </View>
                <Text style={styles.username}>{user.username}</Text>
                <Ionicons name="chevron-forward" size={20} color="#666" style={styles.chevron} />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  closeButton: {
    padding: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
    margin: 20,
    paddingHorizontal: 16,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    paddingVertical: 12,
  },
  usersList: {
    flex: 1,
    paddingHorizontal: 20,
  },
  loadingText: {
    color: '#666',
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
  },
  emptyText: {
    color: '#666',
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    minHeight: 60,
  },
  avatarContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FF6B6B',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  avatar: {
    fontSize: 20,
  },
  username: {
    flex: 1,
    fontSize: 16,
    color: '#fff',
    fontWeight: '500',
  },
  chevron: {
    marginLeft: 8,
  },
});