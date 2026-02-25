import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { supabase } from 'lib/supabase';

type ShareUserRow = {
  id: string;
  username: string | null;
  avatar_url: string | null;
};

type Props = {
  visible: boolean;
  onClose: () => void;

  roomName: string;
  meId: string;

  title?: string;
  webFallbackBase?: string; // default: https://canvascove.us/live/
  limit?: number;

  closeOnSend?: boolean;
  onSent?: (args: { toUserId: string; conversationId: string }) => void;
};

export default function ShareModal({
  visible,
  onClose,
  roomName,
  meId,
  title = 'Share live',
  webFallbackBase = '',
  limit = 40,
  closeOnSend = false,
  onSent,
}: Props) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<ShareUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingTo, setSendingTo] = useState<Record<string, boolean>>({});
  const [sentTo, setSentTo] = useState<Record<string, boolean>>({});

  const debounceRef = useRef<any>(null);

  const deepLink = useMemo(() => Linking.createURL(`/live/${roomName}`), [roomName]);
  const webFallback = useMemo(() => `${webFallbackBase}${encodeURIComponent(roomName)}`, [webFallbackBase, roomName]);

  const fetchUsers = useCallback(async () => {
    if (!meId) return;
    setLoading(true);
    try {
      const base = supabase
        .from('users')
        .select('id, username, avatar_url')
        .neq('id', meId)
        .order('username', { ascending: true })
        .limit(limit);

      const qq = q.trim();
      const { data, error } = qq ? await base.ilike('username', `%${qq}%`) : await base;
      if (error) throw error;

      setUsers((data as any) ?? []);
    } catch (e: any) {
      Alert.alert('Could not load users', e?.message ?? 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [q, meId, limit]);

  // ✅ reset sent state when modal closes (so it resets next open)
  useEffect(() => {
    if (!visible) {
      setSentTo({});
      setSendingTo({});
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(fetchUsers, 250);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [visible, q, fetchUsers]);

  // ✅ Your real DM schema: conversations(participant1_id, participant2_id)
  const getOrCreateConversationId = useCallback(
    async (otherUserId: string): Promise<string> => {
      const found = await supabase
        .from('conversations')
        .select('id')
        .or(
          `and(participant1_id.eq.${meId},participant2_id.eq.${otherUserId}),and(participant1_id.eq.${otherUserId},participant2_id.eq.${meId})`
        )
        .maybeSingle();

      if (!found.error && found.data?.id) return found.data.id as string;

      const created = await supabase
        .from('conversations')
        .insert({
          participant1_id: meId,
          participant2_id: otherUserId,
        } as any)
        .select('id')
        .single();

      if (!created.error && created.data?.id) return created.data.id as string;

      const code = String((created.error as any)?.code ?? '');
      if (code === '23505') {
        const retry = await supabase
          .from('conversations')
          .select('id')
          .or(
            `and(participant1_id.eq.${meId},participant2_id.eq.${otherUserId}),and(participant1_id.eq.${otherUserId},participant2_id.eq.${meId})`
          )
          .maybeSingle();

        if (!retry.error && retry.data?.id) return retry.data.id as string;
      }

      throw new Error(created.error?.message ?? found.error?.message ?? 'Could not create conversation');
    },
    [meId]
  );

  const sendToUser = useCallback(
    async (otherUserId: string) => {
      if (!meId || !otherUserId) return;

      // ✅ lock after sent, and while sending
      if (sendingTo[otherUserId] || sentTo[otherUserId]) return;

      try {
        setSendingTo((p) => ({ ...p, [otherUserId]: true }));

        const conversationId = await getOrCreateConversationId(otherUserId);
        const content = `[[LIVE_INVITE:${encodeURIComponent(roomName)}]] Join the live! 🔴`;

        const ins = await supabase
          .from('messages')
          .insert({
            sender_id: meId,
            recipient_id: otherUserId,
            user_id: meId, // keep for your triggers/policies
            participants: [meId, otherUserId],
            conversation_id: conversationId,
            content,
            seen: false,
          } as any)
          .select('id, conversation_id')
          .single();

        if (ins.error) throw ins.error;

        // ✅ mark as sent until modal closes
        setSentTo((p) => ({ ...p, [otherUserId]: true }));

        onSent?.({ toUserId: otherUserId, conversationId });
        if (closeOnSend) onClose();
      } catch (e: any) {
        Alert.alert('Could not send', e?.message ?? 'Something went wrong');
      } finally {
        setSendingTo((p) => ({ ...p, [otherUserId]: false }));
      }
    },
    [meId, deepLink, webFallback, roomName, sendingTo, sentTo, getOrCreateConversationId, onSent, closeOnSend, onClose]
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kbWrap}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="chevron-down" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={16} color="rgba(255,255,255,0.7)" />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search users…"
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.search}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          {loading ? (
            <View style={{ paddingVertical: 14 }}>
              <ActivityIndicator />
            </View>
          ) : (
            <FlatList
              data={users}
              keyExtractor={(i) => i.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const busy = !!sendingTo[item.id];
                const sent = !!sentTo[item.id];
                const disabled = busy || sent;
                const name = item.username ?? 'User';

                return (
                  <View style={styles.row}>
                    <Image
                      source={item.avatar_url ? { uri: item.avatar_url } : require('assets/images/avatarplaceholder.png')}
                      style={styles.avatar}
                    />

                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{name}</Text>
                    </View>

                    <TouchableOpacity
                      disabled={disabled}
                      onPress={() => sendToUser(item.id)}
                      style={[styles.sendBtn, disabled && { opacity: 0.45 }]}
                    >
                      <Text style={styles.sendText}>{busy ? 'Sending…' : sent ? 'Sent' : 'Send'}</Text>
                    </TouchableOpacity>
                  </View>
                );
              }}
              ListEmptyComponent={<Text style={styles.empty}>No users found.</Text>}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  kbWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },

  sheet: {
    marginHorizontal: 12,
    marginBottom: 18,
    backgroundColor: '#151515',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#222',
    maxHeight: 540,
  },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { color: '#fff', fontWeight: '900', fontSize: 14 },

  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1f1f1f',
    borderRadius: 12,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  search: { flex: 1, paddingVertical: 10, color: '#fff' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#1f1f1f',
    marginBottom: 10,
  },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#333' },
  name: { color: '#fff', fontWeight: '900' },

  sendBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  sendText: { color: '#fff', fontWeight: '900' },

  empty: { color: '#aaa', paddingVertical: 14, textAlign: 'center' },
});