// messages.tsx - fixed messages screen showing conversation threads

import React, { useEffect, useState } from 'react';
import {
  View,
  FlatList,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import { useRouter } from 'expo-router';
import AuthGuard from '@components/AuthGuard';
import { Ionicons } from '@expo/vector-icons';
import CreateMessageModal from '@components/CreateMessageModal';

export default function MessagesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState<any[]>([]);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    const fetchConversations = async () => {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) return;

      const { data, error } = await supabase
        .from('conversations')
        .select('id, participant1_id, participant2_id')
        .or(`participant1_id.eq.${user.id},participant2_id.eq.${user.id}`);

      if (!error && data) {
        setConversations(data);
      }
      setLoading(false);
    };

    fetchConversations();
  }, []);

  const getOtherParticipant = (conversation, userId) => {
    return conversation.participant1_id === userId
      ? conversation.participant2_id
      : conversation.participant1_id;
  };

  const handleOpenConversation = async (conversation) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const otherId = getOtherParticipant(conversation, user.id);
    router.push(`/conversation?recipient_id=${otherId}`);
  };

  const openModal = () => setModalVisible(true);
  const closeModal = () => setModalVisible(false);

  const renderItem = ({ item }) => (
    <TouchableOpacity onPress={() => handleOpenConversation(item)} style={styles.item}>
      <Text style={{ color: colors.text }}>
        Conversation with: {item.participant1_id} & {item.participant2_id}
      </Text>
    </TouchableOpacity>
  );

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {loading ? (
          <ActivityIndicator size="large" color={colors.text} />
        ) : (
          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderItem}
            ListEmptyComponent={<Text style={{ color: colors.text }}>No conversations yet.</Text>}
          />
        )}

        <TouchableOpacity style={[styles.fab, { backgroundColor: colors.primary }]} onPress={openModal}>
          <Ionicons name="create-outline" size={28} color="#fff" />
        </TouchableOpacity>

        <CreateMessageModal visible={modalVisible} onClose={closeModal} />
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  item: {
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    borderRadius: 30,
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
  },
});
