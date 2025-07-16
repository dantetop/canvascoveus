import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import { useLocalSearchParams } from 'expo-router';

export default function Conversation() {
  const { recipient_id } = useLocalSearchParams<{ recipient_id: string }>();
  const { colors } = useTheme();

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    const fetchMessages = async () => {
      if (!recipient_id) return;

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order('created_at', { ascending: true });

      if (!error && data) {
        const filtered = data.filter(
          (msg) =>
            (msg.sender_id === user.id && msg.receiver_id === recipient_id) ||
            (msg.sender_id === recipient_id && msg.receiver_id === user.id)
        );
        setMessages(filtered);
      }
    };

    fetchMessages();
  }, [recipient_id]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !recipient_id) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    // Step 1: Ensure conversation exists
    const { data: existingThread } = await supabase
      .from('conversations')
      .select('*')
      .or(`participant1_id.eq.${user.id},participant2_id.eq.${user.id}`);

    let conversationId;
    if (existingThread && existingThread.length > 0) {
      const found = existingThread.find(
        (c) =>
          (c.participant1_id === user.id && c.participant2_id === recipient_id) ||
          (c.participant1_id === recipient_id && c.participant2_id === user.id)
      );
      if (found) conversationId = found.id;
    }

    // Step 2: Create if missing
    if (!conversationId) {
      const { data: newConv, error: convError } = await supabase
        .from('conversations')
        .insert({ participant1_id: user.id, participant2_id: recipient_id })
        .select()
        .single();

      if (convError) {
        console.error('Conversation creation failed:', convError);
        return;
      }

      conversationId = newConv.id;
    }

    // Step 3: Send message
    // Step 3: Send message
const { error: messageError } = await supabase.from('messages').insert({
  sender_id: user.id,
  receiver_id: recipient_id,
  conversation_id: conversationId,
  message: newMessage.trim(),
});

if (messageError) {
  console.error('❌ Message send failed:', messageError.message || messageError);
  return;
}

// Success: update local state
setMessages((prev) => [
  ...prev,
  {
    sender_id: user.id,
    receiver_id: recipient_id,
    message: newMessage.trim(),
    created_at: new Date().toISOString(),
  },
]);
setNewMessage('');
flatListRef.current?.scrollToEnd({ animated: true });
  };

  const renderItem = ({ item }: { item: any }) => {
    const isSender = item.sender_id !== recipient_id;
    return (
      <View
        style={[
          styles.messageBubble,
          {
            alignSelf: isSender ? 'flex-end' : 'flex-start',
            backgroundColor: isSender ? colors.primary : colors.card,
          },
        ]}
      >
        <Text style={{ color: isSender ? '#fff' : colors.text }}>{item.message}</Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderItem}
        keyExtractor={(_, index) => index.toString()}
        contentContainerStyle={{ padding: 10 }}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />
      <View style={[styles.inputContainer, { borderTopColor: colors.border }]}>
        <TextInput
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Type a message"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <TouchableOpacity onPress={sendMessage} style={styles.sendButton}>
          <Text style={{ color: 'white' }}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  messageBubble: {
    maxWidth: '75%',
    padding: 10,
    borderRadius: 8,
    marginVertical: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginRight: 10,
  },
  sendButton: {
    backgroundColor: '#4caf50',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
});