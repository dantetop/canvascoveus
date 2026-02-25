// Messages.tsx (typed + cleaned, keeps your logic)

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';

type UserLite = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  last_active_at?: string | null;
};

type ConversationRow = {
  id: string;
  participant1_id: string | null;
  participant2_id: string | null;
  participant1: UserLite | null;
  participant2: UserLite | null;
};

type LatestMessage = {
  content: string | null;
  created_at: string;
  image_url: string | null;
};

type ConversationUIRow = ConversationRow & {
  latest_message_content: string;
  latest_message_at: string | null;
  latest_message_image_url: string | null;
};

type ReadMap = Record<string, boolean>;

const STORAGE_KEY = 'readConversations';

const HIDDEN_TOKEN_RE = /\[\[[A-Z0-9_]+:[^\]]+\]\]/g;

const stripHiddenTokens = (text?: string | null) => {
  if (!text) return '';
  return text.replace(HIDDEN_TOKEN_RE, '').replace(/\s+/g, ' ').trim();
};

export default function Messages() {
  const { colors } = useTheme();
  const router = useRouter();

  const [conversations, setConversations] = useState<ConversationUIRow[]>([]);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<UserLite[]>([]);
  const [authUserId, setAuthUserId] = useState<string>('');
  const [readConversations, setReadConversations] = useState<ReadMap>({});

  // --- AsyncStorage: load local read state
  const loadReadConversations = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      setReadConversations(stored ? (JSON.parse(stored) as ReadMap) : {});
    } catch (err) {
      console.error('Failed to load readConversations from storage:', err);
      setReadConversations({});
    }
  };

  // --- fetchLatestMessage helper
  const fetchLatestMessage = async (conversationId: string): Promise<LatestMessage | null> => {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('content, created_at, image_url')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) {
        console.error(`Error fetching latest message for ${conversationId}:`, error.message || error);
        return null;
      }

      return (data?.[0] as LatestMessage) ?? null;
    } catch (err) {
      console.error('fetchLatestMessage caught error:', err);
      return null;
    }
  };

  // --- fetchConversations (enrich with latest message)
  const fetchConversations = async (userId: string) => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from('conversations')
        .select(
          `
          id,
          participant1_id,
          participant2_id,
          participant1:participant1_id (
            id,
            username,
            avatar_url,
            last_active_at
          ),
          participant2:participant2_id (
            id,
            username,
            avatar_url,
            last_active_at
          )
        `
        )
        .or(`participant1_id.eq.${userId},participant2_id.eq.${userId}`)
        .order('last_message_at', { ascending: false });

      if (error) {
        console.error('Fetch conversations error:', error.message || error);
        return;
      }

      const rows = (data as ConversationRow[]) || [];

      const enriched: ConversationUIRow[] = await Promise.all(
        rows.map(async (conv) => {
          const latest = await fetchLatestMessage(conv.id);
          return {
            ...conv,
            latest_message_content: latest?.content ?? '',
            latest_message_at: latest?.created_at ?? null,
            latest_message_image_url: latest?.image_url ?? null,
          };
        })
      );

      setConversations(enriched);
    } catch (err) {
      console.error('fetchConversations caught error:', err);
    }
  };

  // --- Init: get user, load local read state, fetch conversations
  useEffect(() => {
    const init = async () => {
      try {
        const { data: authData, error: authErr } = await supabase.auth.getUser();
        if (authErr) console.warn('Auth getUser error:', authErr);

        const userId = authData?.user?.id;
        if (userId) {
          setAuthUserId(userId);
          await loadReadConversations();
          await fetchConversations(userId);
        }
      } catch (err) {
        console.error('Init error:', err);
      }
    };

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Realtime subscription to messages (refetch conversations on new message)
  useEffect(() => {
    if (!authUserId) return;

    let isMounted = true;

    const channel = supabase
      .channel('realtime-messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `recipient_id=eq.${authUserId}`,
        },
        async (payload: any) => {
          if (!isMounted) return;

          fetchConversations(authUserId).catch((e) =>
            console.error('fetchConversations error:', e)
          );

          try {
            const storedReads = await AsyncStorage.getItem(STORAGE_KEY);
            const reads = storedReads ? (JSON.parse(storedReads) as ReadMap) : {};
            const updatedReads: ReadMap = {
              ...reads,
              [payload?.new?.conversation_id]: false,
            };

            setReadConversations(updatedReads);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedReads));
          } catch (err) {
            console.error('Error updating readConversations on new message:', err);
          }
        }
      )
      .subscribe();

    // polling fallback
    const pollInterval = setInterval(() => {
      if (!isMounted) return;
      fetchConversations(authUserId).catch(() => {});
    }, 5000);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [authUserId]);

  // --- markConversationAsRead
  const markConversationAsRead = async (conversationId: string) => {
    const userId = authUserId;
    if (!userId || !conversationId) return;

    try {
      const { data: messagesData, error: messagesErr } = await supabase
        .from('messages')
        .select('id, sender_id')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });

      if (messagesErr) {
        console.error('Error fetching messages for markConversationAsRead:', messagesErr);
      }

      const otherMessages = (messagesData || []).filter((m: any) => m.sender_id !== userId);
      const otherMessageIds = otherMessages.map((m: any) => m.id as string);

      if (otherMessageIds.length === 0) {
        const updatedLocal: ReadMap = { ...readConversations, [conversationId]: true };
        setReadConversations(updatedLocal);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedLocal));
        return;
      }

      const { data: readsData, error: readsErr } = await supabase
        .from('message_reads')
        .select('message_id')
        .in('message_id', otherMessageIds)
        .eq('user_id', userId);

      if (readsErr) console.error('Error fetching message_reads:', readsErr);

      const alreadyReadIds = new Set((readsData || []).map((r: any) => r.message_id as string));
      const unseenIds = otherMessageIds.filter((id) => !alreadyReadIds.has(id));

      if (unseenIds.length > 0) {
        const inserts = unseenIds.map((mid) => ({ message_id: mid, user_id: userId }));
        const { error: insertErr } = await supabase
          .from('message_reads')
          .upsert(inserts, { onConflict: 'message_id,user_id' }); // ✅ string, not array

        if (insertErr) console.error('Error inserting into message_reads:', insertErr);
      }

      const updated: ReadMap = { ...readConversations, [conversationId]: true };
      setReadConversations(updated);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (err) {
      console.error('markConversationAsRead error:', err);

      const updated: ReadMap = { ...readConversations, [conversationId]: true };
      setReadConversations(updated);
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (sErr) {
        console.error('Failed to persist readConversations after error:', sErr);
      }
    }
  };

  // --- search users
  const handleSearch = async (text: string) => {
    setSearch(text);
    if (!text.trim()) return setSearchResults([]);

    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, username, avatar_url')
        .ilike('username', `%${text.trim()}%`);

      if (error) {
        console.error('User search error:', error);
        setSearchResults([]);
      } else {
        setSearchResults((data as UserLite[]) || []);
      }
    } catch (err) {
      console.error('handleSearch caught error:', err);
      setSearchResults([]);
    }
  };

  // --- create/start conversation and navigate
  const handleStartConversation = async (targetUser: UserLite) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const senderId = sessionData?.session?.user?.id;

      if (!token || !senderId || !targetUser?.id) {
        return Alert.alert('Cannot start conversation. Missing user info.');
      }

      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.conversationFunction, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          participant1_id: senderId,
          participant2_id: targetUser.id,
        }),
      });

      const result = await response.json();

      if (!result?.conversation_id) {
        Alert.alert('Failed to start conversation.');
        return;
      }

      await markConversationAsRead(result.conversation_id);
      await fetchConversations(authUserId);

      router.push({
        pathname: `/conversation/${result.conversation_id}`,
        params: { from: 'messages' },
      });
    } catch (err) {
      console.error('handleStartConversation error:', err);
      Alert.alert('Error starting conversation');
    }
  };

  // --- format last seen helper
  const formatLastSeen = (timestamp?: string | null) => {
    if (!timestamp) return '';
    const diff = Date.now() - new Date(timestamp).getTime();
    if (diff < 5 * 60 * 1000) return 'active';
    return `${Math.floor(diff / 60000)} min ago`;
  };

  // --- delete conversation
  const handleDeleteConversation = async (conversationId: string) => {
    Alert.alert('Delete Conversation', 'Are you sure you want to delete this conversation?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase.from('conversations').delete().eq('id', conversationId);
            if (error) {
              console.error('Error deleting conversation:', error);
              return Alert.alert('Failed to delete conversation');
            }

            setConversations((prev) => prev.filter((c) => c.id !== conversationId));

            const updatedReads: ReadMap = { ...readConversations };
            delete updatedReads[conversationId];
            setReadConversations(updatedReads);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedReads));
          } catch (err) {
            console.error('handleDeleteConversation caught error:', err);
            Alert.alert('Failed to delete conversation');
          }
        },
      },
    ]);
  };

  const renderConversation = ({ item }: { item: ConversationUIRow }) => {
    const isSelfP1 = item.participant1_id === authUserId;
    const otherUser = isSelfP1 ? item.participant2 : item.participant1;
    const fallbackId = isSelfP1 ? item.participant2_id : item.participant1_id;
    const isRead = !!readConversations[item.id];
    const activeStatus = formatLastSeen(otherUser?.last_active_at ?? null);
    const raw = item.latest_message_content ?? '';
    const preview = stripHiddenTokens(raw);
    const isLiveInvite = raw.includes('[[LIVE_INVITE:');
    const avatarSource =
      otherUser?.avatar_url
        ? { uri: otherUser.avatar_url }
        : require('assets/images/avatarplaceholder.png');

    return (
      <TouchableOpacity
        onPress={async () => {
          await markConversationAsRead(item.id);
          fetchConversations(authUserId).catch((e) =>
            console.error('fetchConversations error after marking read:', e)
          );

          router.push({
            pathname: `/conversation/${item.id}`,
            params: { from: 'messages' },
          });
        }}
        onLongPress={() => handleDeleteConversation(item.id)}
        delayLongPress={600}
        style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}
      >
        <View style={{ position: 'relative' }}>
          <Image source={avatarSource} style={{ width: 32, height: 32, borderRadius: 16, marginRight: 10 }} />
          {activeStatus === 'active' && (
            <View
              style={{
                position: 'absolute',
                right: 2,
                bottom: 2,
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: 'green',
              }}
            />
          )}
        </View>

        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text }}>
            {otherUser?.username || `User ${fallbackId?.slice(0, 8)}...`}
          </Text>

          <Text
            style={{
              color: colors.textSecondary,
              fontWeight: isRead ? 'normal' : 'bold',
            }}
            numberOfLines={1}
          >
            

{preview
  ? preview
  : item.latest_message_image_url
  ? '📷 Photo'
  : isLiveInvite
  ? '🔴 Live Invite!'
  : 'Media Attachment'}
          </Text>

          <Text style={{ fontSize: 10, color: colors.textSecondary }}>
            {item.latest_message_at
              ? new Date(item.latest_message_at).toLocaleString([], {
                  month: '2-digit',
                  day: '2-digit',
                  year: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                })
              : ''}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Messages</Text>
      </View>

      <TextInput
        placeholder="Search users..."
        placeholderTextColor={colors.textSecondary}
        style={[styles.searchBar, { borderColor: colors.border, color: colors.text }]}
        value={search}
        onChangeText={handleSearch}
      />

      {search.length > 0 ? (
        <FlatList
          data={searchResults}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const avatarSource =
              item.avatar_url ? { uri: item.avatar_url } : require('assets/images/avatarplaceholder.png');

            return (
              <TouchableOpacity
                onPress={() => handleStartConversation(item)}
                activeOpacity={0.7}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16 }}
              >
                <Image source={avatarSource} style={{ width: 32, height: 32, borderRadius: 16, marginRight: 10 }} />
                <Text style={{ color: colors.text }}>{item.username ?? 'User'}</Text>
              </TouchableOpacity>
            );
          }}
        />
      ) : conversations.length === 0 ? (
        <Text style={{ color: colors.text, marginTop: 20, textAlign: 'center' }}>No conversations yet.</Text>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          renderItem={renderConversation}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: 20,
    marginBottom: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  searchBar: {
    borderWidth: 1,
    borderRadius: 10,
    marginHorizontal: 16,
    padding: 10,
    marginBottom: 10,
  },
});
