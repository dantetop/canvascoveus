// CreateMessageModal.tsx - fixed with working user search and conversation route

import React, { useState, useEffect } from 'react';
import {
  View,
  Modal,
  TextInput,
  FlatList,
  TouchableOpacity,
  Text,
  StyleSheet,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';

export default function CreateMessageModal({ visible, onClose }) {
  const { colors } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const router = useRouter();

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      handleSearch(searchQuery);
    }, 300);
    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  const handleSearch = async (query: string) => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const { data, error } = await supabase
      .from('users')
      .select('id, username, avatar_url')
      .ilike('username', `%${query}%`);

    if (error) {
      console.error('Search error:', error);
    } else {
      setResults(data || []);
    }
  };

  const startConversation = (user) => {
    onClose();
    router.push(`/conversation?recipient_id=${user.id}&name=${user.username}`);
  };

  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide">
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <TextInput
          placeholder="Search users..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => startConversation(item)} style={styles.item}>
              <Text style={{ color: colors.text }}>{item.username}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
  },
  item: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
});
