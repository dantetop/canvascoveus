import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Alert,
  Image,
  AppState,
  AppStateStatus,
  Vibration,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ImageViewing from 'react-native-image-viewing';
import { Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Video, ResizeMode } from 'expo-av';
import ReportConversationModal from '@components/ReportConversationModal';

type SelectedMedia = {
  uri: string;
  type: 'image' | 'video';
  mimeType?: string | null;
};

type HiddenMeta = Record<string, string>;

/**
 * UI SIZE TUNING (easy place to tweak chat bubble sizing)
 * ------------------------------------------------------
 * - BUBBLE_MAX_WIDTH controls the max width of the chat bubble container
 * - MEDIA_BUBBLE_WIDTH / MEDIA_BUBBLE_HEIGHT control image/video bubble size
 * - COMPOSER_PREVIEW_SIZE controls the selected media preview in the input
 * - NEW_BADGE_* controls the "NEW" badge size
 */
const BUBBLE_MAX_WIDTH = '78%' as const;
const MEDIA_BUBBLE_WIDTH = 170;
const MEDIA_BUBBLE_HEIGHT = 220;
const COMPOSER_PREVIEW_SIZE = 100;
const NEW_BADGE_HPAD = 8;
const NEW_BADGE_VPAD = 2;

/** Light blue incoming flash color (replaces pink primary for "NEW"/flash) */
const INCOMING_FLASH_COLOR = '#66BFFF';
const INCOMING_FLASH_BORDER = '#8DD3FF';

const HIDDEN_TOKEN_REGEX = /\[\[([a-zA-Z0-9_]+):([\s\S]*?)\]\]/g;

export default function Conversation() {
  const { id: conversationId, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { colors } = useTheme();
  const router = useRouter();

  const didInitialAutoScrollRef = useRef(false);
  const pendingInitialAutoScrollRef = useRef(false);

  const [messages, setMessages] = useState<any[]>([]);
  const messagesRef = useRef<any[]>([]);
  const [input, setInput] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const appState = useRef<AppStateStatus>(AppState.currentState);

  const [currentUserId, setCurrentUserId] = useState('');
  const [myUsername, setMyUsername] = useState('');
  const [myAvatarUrl, setMyAvatarUrl] = useState('');

  const [recipientId, setRecipientId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientAvatarUrl, setRecipientAvatarUrl] = useState('');

  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia | null>(null);
  const [isSending, setIsSending] = useState(false);

  const [menuVisible, setMenuVisible] = useState(false);
  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [isBlockedByThem, setIsBlockedByThem] = useState(false);

  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImages, setViewerImages] = useState<{ uri: string }[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const initialAutoScrollActiveRef = useRef(false);
  const initialAutoScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<TextInput>(null);
  const [reportVisible, setReportVisible] = useState(false);

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingOriginal, setEditingOriginal] = useState<string>('');

  const [recentIncomingIds, setRecentIncomingIds] = useState<Record<string, boolean>>({});
 
  const isSendDisabled =
    isBlockedByMe ||
    isBlockedByThem ||
    isSending ||
    (!input.trim() && !selectedMedia);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
  didInitialAutoScrollRef.current = false;
  initialAutoScrollActiveRef.current = false;

  if (initialAutoScrollTimerRef.current) {
    clearTimeout(initialAutoScrollTimerRef.current);
    initialAutoScrollTimerRef.current = null;
  }

  return () => {
    if (initialAutoScrollTimerRef.current) {
      clearTimeout(initialAutoScrollTimerRef.current);
      initialAutoScrollTimerRef.current = null;
    }
  };
}, [conversationId]);

  useEffect(() => {
  didInitialAutoScrollRef.current = false;
  pendingInitialAutoScrollRef.current = false;
}, [conversationId]);
  // ---------------------------
  // Hidden metadata helpers (shared post metadata only)
  // ---------------------------
  const parseHiddenTokens = (text?: string | null): HiddenMeta => {
    const out: HiddenMeta = {};
    if (!text) return out;

    let match: RegExpExecArray | null;
    HIDDEN_TOKEN_REGEX.lastIndex = 0;

    while ((match = HIDDEN_TOKEN_REGEX.exec(text)) !== null) {
      const key = match[1];
      const raw = match[2] ?? '';
      try {
        out[key] = decodeURIComponent(raw);
      } catch {
        out[key] = raw;
      }
    }

    return out;
  };

  const stripHiddenTokens = (text?: string | null) => {
    if (!text) return '';
    return text.replace(HIDDEN_TOKEN_REGEX, '').replace(/\s{2,}/g, ' ').trim();
  };

  const appendHiddenTokens = (baseText: string, meta: HiddenMeta) => {
    const visible = (baseText || '').trim();
    const parts = Object.entries(meta)
      .filter(([, v]) => v !== undefined && v !== null && String(v).length > 0)
      .map(([k, v]) => `[[${k}:${encodeURIComponent(String(v))}]]`);
    return [visible, ...parts].filter(Boolean).join(' ').trim();
  };


  const getLiveInviteId = (msg: any) => {
  const meta = parseHiddenTokens(msg?.content);
  return meta.LIVE_INVITE || null;
};


  const getShareMeta = (msg: any) => {
    const meta = parseHiddenTokens(msg?.content);

    return {
      artworkId: meta.shared_artwork_id || null,
      ownerId: meta.shared_owner_id || null,
      ownerUsername: meta.shared_owner_username || null,
      ownerAvatar: meta.shared_owner_avatar || null,
      mediaType: (meta.shared_media_type as 'image' | 'video' | null) || null,
      mediaUrl: meta.shared_media_url || null,
      thumbUrl: meta.shared_thumb_url || null,
      caption: meta.shared_caption || null,
    };
  };

  const isSharedPostMessage = (msg: any) => !!getShareMeta(msg).artworkId;

  // ---------------------------
  // Media helpers
  // ---------------------------
  const isVideoUrl = (url?: string | null) => {
    if (!url) return false;
    const lower = url.toLowerCase().split('?')[0];
    return (
      lower.endsWith('.mp4') ||
      lower.endsWith('.mov') ||
      lower.endsWith('.m4v') ||
      lower.endsWith('.webm')
    );
  };

  const getRawMessageMediaUrl = (msg: any) => msg?.image_url || msg?.media_url || null;

  const getMessageMediaType = (msg: any): 'image' | 'video' | null => {
    const share = getShareMeta(msg);
    if (share.mediaType) return share.mediaType;

    const rawUrl = getRawMessageMediaUrl(msg);
    if (isVideoUrl(rawUrl)) return 'video';
    return rawUrl ? 'image' : null;
  };

  const getDisplayMediaUrl = (msg: any) => {
    const share = getShareMeta(msg);
    return share.mediaUrl || getRawMessageMediaUrl(msg) || null;
  };

  const getPreviewMediaUrl = (msg: any) => {
    const share = getShareMeta(msg);
    const mediaType = getMessageMediaType(msg);
    const rawUrl = getRawMessageMediaUrl(msg);

    if (mediaType === 'video') {
      return share.thumbUrl || (rawUrl && !isVideoUrl(rawUrl) ? rawUrl : null);
    }

    return rawUrl || share.thumbUrl || share.mediaUrl || null;
  };

  // ---------------------------
  // Hydration / normalization
  // ---------------------------
  const hydrateSender = (senderId: string) => {
    if (senderId === currentUserId) {
      return {
        id: currentUserId,
        username: myUsername || undefined,
        avatar_url: myAvatarUrl || undefined,
      };
    }

    if (senderId === recipientId) {
      return {
        id: recipientId,
        username: recipientName || undefined,
        avatar_url: recipientAvatarUrl || undefined,
      };
    }

    return { id: senderId };
  };

  const normalizeMessage = (msg: any) => {
    const existingSender = msg?.sender || {};
    const hydrated = hydrateSender(msg.sender_id);

    return {
      ...msg,
      sender: {
        ...hydrated,
        ...existingSender,
        id: existingSender.id || hydrated.id || msg.sender_id,
        username: existingSender.username || hydrated.username,
        avatar_url: existingSender.avatar_url || hydrated.avatar_url,
      },
    };
  };

  const scrollToBottomSoon = () => {
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });
  };

  const flashIncomingMessage = (messageId: string) => {
    setRecentIncomingIds((prev) => ({ ...prev, [messageId]: true }));

    setTimeout(() => {
      setRecentIncomingIds((prev) => {
        const next = { ...prev };
        delete next[messageId];
        return next;
      });
    }, 4000);
  };

  const markConversationRead = async (convId: string) => {
    const storedReads = await AsyncStorage.getItem('readConversations');
    const readConversations = storedReads ? JSON.parse(storedReads) : {};
    readConversations[convId] = true;
    await AsyncStorage.setItem('readConversations', JSON.stringify(readConversations));
  };

  const checkBlockStatus = async (userId: string, recipient: string) => {
    const { data: blockedByMe } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('blocker_id', userId)
      .eq('blocked_id', recipient)
      .maybeSingle();

    const { data: blockedByThem } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('blocker_id', recipient)
      .eq('blocked_id', userId)
      .maybeSingle();

    setIsBlockedByMe(!!blockedByMe);
    setIsBlockedByThem(!!blockedByThem);
  };

  const refreshBlockStatus = useCallback(() => {
    if (!currentUserId || !recipientId) return;
    checkBlockStatus(currentUserId, recipientId);
  }, [currentUserId, recipientId]);

  const markMessagesAsSeen = async (userIdOverride?: string) => {
    const uid = userIdOverride || currentUserId;
    if (!conversationId || !uid) return;

    const { error } = await supabase
      .from('messages')
      .update({ seen: true })
      .eq('conversation_id', conversationId)
      .eq('recipient_id', uid)
      .eq('seen', false);

    if (error) {
      console.error('Failed to mark messages as seen:', error);
    }
  };

  const startCall = () => {
    if (isBlockedByMe || isBlockedByThem) {
      Alert.alert(
        'Unavailable',
        isBlockedByMe ? 'You blocked this user.' : 'This user has blocked you.'
      );
      return;
    }

    if (!recipientId) {
      Alert.alert('Error', 'Recipient not found.');
      return;
    }

    router.push({
      pathname: '/calls/outgoing',
      params: { conversationId, receiverId: recipientId, attempt: String(Date.now()) },
    });
  };

  const handleViewProfile = () => {
    if (!recipientId) return;
    setMenuVisible(false);
    router.push(`/profile/${recipientId}`);
  };

  const handleBlockUser = () => {
    setMenuVisible(false);

    if (isBlockedByMe) {
      Alert.alert('Unblock User', 'Do you want to unblock this user?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          onPress: async () => {
            const { error } = await supabase
              .from('blocked_users')
              .delete()
              .eq('blocker_id', currentUserId)
              .eq('blocked_id', recipientId);

            if (error) {
              console.error('Unblock error:', error);
              Alert.alert('Error', 'Could not unblock user.');
              return;
            }

            setIsBlockedByMe(false);
          },
        },
      ]);
    } else {
      Alert.alert('Block User', 'Are you sure you want to block this user?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('blocked_users')
              .upsert(
                { blocker_id: currentUserId, blocked_id: recipientId },
                { onConflict: 'blocker_id,blocked_id' }
              );

            if (error) {
              console.error('Block error:', error);
              Alert.alert('Error', 'Could not block user.');
              return;
            }

            setIsBlockedByMe(true);
          },
        },
      ]);
    }
  };

  const handleSearchConversation = () => {
    setMenuVisible(false);
    setIsSearching(true);
  };

  const handleLinkPress = async (url: string) => {
    try {
      const finalUrl = url.startsWith('http') ? url : `https://${url}`;
      const supported = await Linking.canOpenURL(finalUrl);
      if (supported) {
        await Linking.openURL(finalUrl);
      } else {
        Alert.alert('Cannot open URL', finalUrl);
      }
    } catch (err) {
      console.error('Failed to open URL:', err);
      Alert.alert('Error', 'Could not open the link.');
    }
  };


  


  const renderMessageWithLinks = (text: string) => {
    if (!text) return null;
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);

    return parts.map((part, index) => {
      const isUrl = /^https?:\/\//i.test(part);
      if (isUrl) {
        return (
          <Text
            key={`${part}-${index}`}
            style={{ color: '#4da6ff', textDecorationLine: 'underline' }}
            onPress={() => handleLinkPress(part)}
          >
            {part}
          </Text>
        );
      }

      return (
        <Text key={`${index}`} style={{ color: colors.text }}>
          {part}
        </Text>
      );
    });
  };

  const pickerAssetToSelected = (asset: ImagePicker.ImagePickerAsset): SelectedMedia => {
    const byType = asset.type === 'video' ? 'video' : 'image';
    const byMime = asset.mimeType?.startsWith('video/') ? 'video' : null;
    const byUri = isVideoUrl(asset.uri) ? 'video' : null;

    return {
      uri: asset.uri,
      type: byMime || byUri || byType,
      mimeType: asset.mimeType,
    };
  };

  const uploadMedia = async (media: SelectedMedia): Promise<string | null> => {
    try {
      const inferredExtFromUri = media.uri.split('.').pop()?.split('?')[0]?.toLowerCase();
      const ext = inferredExtFromUri || (media.type === 'video' ? 'mp4' : 'jpg');
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const filePath = `chat/${fileName}`;
      const isVideo = media.type === 'video';

      const formData = new FormData();
      formData.append(
        'file',
        {
          uri: media.uri,
          name: fileName,
          type: media.mimeType || (isVideo ? 'video/mp4' : `image/${ext}`),
        } as any
      );

      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error('No session');

      const res = await fetch(
        `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/chat-images/${filePath}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sessionData.session.access_token}`,
          },
          body: formData,
        }
      );

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text);
      }

      const { data } = supabase.storage.from('chat-images').getPublicUrl(filePath);
      return data.publicUrl;
    } catch (error) {
      console.error('UPLOAD ERROR:', error);
      return null;
    }
  };

  const fetchRecipientId = async (userId: string) => {
    const { data, error } = await supabase
      .from('conversations')
      .select('participant1_id, participant2_id')
      .eq('id', conversationId)
      .single();

    if (error) {
      console.error('Error fetching conversation:', error);
      return;
    }

    if (data) {
      const recipient = data.participant1_id === userId ? data.participant2_id : data.participant1_id;

      setRecipientId(recipient);
      await checkBlockStatus(userId, recipient);

      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('username, avatar_url')
        .eq('id', recipient)
        .single();

      if (userError) {
        console.error('Error fetching user:', userError);
        return;
      }

      if (userData) {
        setRecipientName(userData.username || recipient);
        setRecipientAvatarUrl(userData.avatar_url || '');
      }
    }
  };

const startInitialAutoScrollWindow = () => {
  if (didInitialAutoScrollRef.current) return;

  initialAutoScrollActiveRef.current = true;

  // Kick a few times to catch late layout/image/video sizing
  const delays = [0, 60, 140, 260, 420, 700, 1100, 1500];
  delays.forEach((delay) => {
    setTimeout(() => {
      if (!initialAutoScrollActiveRef.current) return;
      flatListRef.current?.scrollToEnd({ animated: false });
    }, delay);
  });

  if (initialAutoScrollTimerRef.current) clearTimeout(initialAutoScrollTimerRef.current);
  initialAutoScrollTimerRef.current = setTimeout(() => {
    initialAutoScrollActiveRef.current = false;
    didInitialAutoScrollRef.current = true;
  }, 1800);
};

  const fetchMessages = async (userIdOverride?: string) => {
    const uid = userIdOverride || currentUserId;
    if (!conversationId || typeof conversationId !== 'string') return;

    const { data, error } = await supabase
      .from('messages')
      .select(`
        id,
        content,
        sender_id,
        recipient_id,
        created_at,
        image_url,
        media_url,
        seen,
        deleted_by_sender,
        deleted_by_recipient,
        sender:sender_id (
          id,
          username,
          avatar_url
        )
      `)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching messages:', error.message);
      return;
    }

    const filtered = (data || []).filter((msg: any) => {
      if (msg.sender_id === uid) return !msg.deleted_by_sender;
      return !msg.deleted_by_recipient;
    });

    const normalized = filtered.map(normalizeMessage);

    // Backfill missing incoming messages (helps when realtime misses an intermittent first message)
    const prevIds = new Set(messagesRef.current.map((m) => m.id));
    const newIncoming = normalized.filter(
      (m) => !prevIds.has(m.id) && m.sender_id === recipientId && m.sender_id !== currentUserId
    );

    if (newIncoming.length > 0) {
      newIncoming.forEach((m) => flashIncomingMessage(m.id));
      Vibration.vibrate(15);
      scrollToBottomSoon();
    }

    setMessages(normalized);
    if (!didInitialAutoScrollRef.current && normalized.length > 0) {
  pendingInitialAutoScrollRef.current = true;
}
if (!didInitialAutoScrollRef.current && normalized.length > 0) {
  startInitialAutoScrollWindow();
}
    await markConversationRead(conversationId);
  };


  const sendMessageDirect = async ({
    recipient_id,
    content,
    localMedia,
  }: {
    recipient_id: string;
    content: string | null;
    localMedia: SelectedMedia | null;
  }): Promise<boolean> => {
    const visibleContent = (content || '').trim();
    if (!visibleContent && !localMedia) return false;

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;

    if (!token) {
      Alert.alert('Cannot send message. Missing auth.');
      return false;
    }

    try {
      let uploadedUrl: string | null = null;
      if (localMedia) {
        uploadedUrl = await uploadMedia(localMedia);
        if (!uploadedUrl) {
          Alert.alert('Media upload failed');
          return false;
        }
      }

      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.messagesFunction, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipient_id,
          content: visibleContent || '',
          image_url: uploadedUrl || null,
        }),
      });

      if (!response.ok) {
        let msg = 'Failed to send message.';
        try {
          const error = await response.json();
          console.error('Message send error:', error);
          msg = error?.error || error?.message || msg;
        } catch {}
        Alert.alert(msg);
        return false;
      }

      // Extra safety fetch right after send so chat updates even if realtime is late
      await fetchMessages(currentUserId);
      return true;
    } catch (err) {
      console.error('Network error sending message:', err);
      Alert.alert('Could not send message. Try again.');
      return false;
    }
  };

  const updateMessage = async (messageId: string, newContent: string) => {
    const trimmed = newContent.trim();
    if (!trimmed) return;

    const original = messages.find((m) => m.id === messageId);
    const originalMeta = parseHiddenTokens(original?.content);

    // Preserve share metadata if present
    const rebuiltContent = appendHiddenTokens(trimmed, {
      ...(originalMeta.shared_artwork_id ? { shared_artwork_id: originalMeta.shared_artwork_id } : {}),
      ...(originalMeta.shared_owner_id ? { shared_owner_id: originalMeta.shared_owner_id } : {}),
      ...(originalMeta.shared_owner_username
        ? { shared_owner_username: originalMeta.shared_owner_username }
        : {}),
      ...(originalMeta.shared_owner_avatar ? { shared_owner_avatar: originalMeta.shared_owner_avatar } : {}),
      ...(originalMeta.shared_media_type ? { shared_media_type: originalMeta.shared_media_type } : {}),
      ...(originalMeta.shared_media_url ? { shared_media_url: originalMeta.shared_media_url } : {}),
      ...(originalMeta.shared_thumb_url ? { shared_thumb_url: originalMeta.shared_thumb_url } : {}),
      ...(originalMeta.shared_caption ? { shared_caption: originalMeta.shared_caption } : {}),
    });

    const { error } = await supabase
      .from('messages')
      .update({ content: rebuiltContent })
      .eq('id', messageId)
      .eq('sender_id', currentUserId);

    if (error) {
      console.error('Edit error:', error);
      Alert.alert('Error', 'Failed to edit message.');
      return;
    }

    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: rebuiltContent } : m)));
  };

  const handleMessageActions = (messageId: string) => {
    const message = messages.find((m) => m.id === messageId);
    if (!message) return;

    const isSender = message.sender_id === currentUserId;
    if (!isSender) return;

    const hasMedia = !!getDisplayMediaUrl(message);
    const canEdit = !hasMedia && !!stripHiddenTokens(message.content);

    Alert.alert(
      'Message',
      'Choose an action',
      [
        { text: 'Cancel', style: 'cancel' },
        ...(canEdit
          ? [
              {
                text: 'Edit',
                onPress: () => {
                  setEditingMessageId(messageId);
                  setEditingOriginal(stripHiddenTokens(message.content || ''));
                  setInput(stripHiddenTokens(message.content || ''));
                  setSelectedMedia(null);
                  requestAnimationFrame(() => inputRef.current?.focus());
                },
              },
            ]
          : []),
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('messages')
              .update({ deleted_by_sender: true })
              .eq('id', messageId)
              .eq('sender_id', currentUserId);

            if (error) {
              Alert.alert('Error', 'Failed to delete message.');
              console.error(error);
            } else {
              setMessages((prev) => prev.filter((m) => m.id !== messageId));
              if (editingMessageId === messageId) {
                setEditingMessageId(null);
                setEditingOriginal('');
                setInput('');
              }
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const formatTimestamp = (date: string) => {
    if (!date) return '';

    const formatter = new Intl.DateTimeFormat('default', {
      month: '2-digit',
      day: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    return formatter.format(new Date(date));
  };

  const handleMessageMediaPress = (item: any) => {
    const share = getShareMeta(item);

    // Shared post -> always route to artwork page (image or video)
    if (share.artworkId) {
      router.push(`/artwork/${share.artworkId}`);
      return;
    }

    // Normal video messages: keep inline behavior (no fullscreen viewer)
    if (getMessageMediaType(item) === 'video') return;

    // Normal image messages: open image viewer
    const allImages = messages
      .filter((m) => {
        if (isSharedPostMessage(m)) return false;
        if (getMessageMediaType(m) !== 'image') return false;
        return !!getDisplayMediaUrl(m);
      })
      .map((m) => ({ uri: getDisplayMediaUrl(m)! }));

    const currentUrl = getDisplayMediaUrl(item);
    const index = allImages.findIndex((m) => m.uri === currentUrl);
    if (index >= 0) {
      setViewerImages(allImages);
      setViewerIndex(index);
      setViewerVisible(true);
    }
  };

  const openCamera = async () => {
    if (isSending) return;

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Camera permission is needed to take photos/videos.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]) {
      const picked = pickerAssetToSelected(result.assets[0]);
      setIsSending(true);
      const ok = await sendMessageDirect({
        recipient_id: recipientId,
        content: null,
        localMedia: picked,
      });
      setIsSending(false);

      if (ok) {
        setInput('');
        setSelectedMedia(null);
      }
    }
  };

  const openGallery = async () => {
    if (isSending) return;

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Media library permission is needed to select photos/videos.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.7,
    });

    if (!result.canceled && result.assets?.[0]) {
      setSelectedMedia(pickerAssetToSelected(result.assets[0]));
    }
  };

  // Track active conversation (for notifications / app logic)
  useEffect(() => {
    const setActiveConversation = async () => {
      if (!conversationId) return;
      await AsyncStorage.setItem('activeConversationId', conversationId);
    };

    const clearActiveConversation = async () => {
      await AsyncStorage.removeItem('activeConversationId');
    };

    setActiveConversation();

    return () => {
      clearActiveConversation();
    };
  }, [conversationId]);

  // Initial load
  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getUser();
      const userId = data?.user?.id || '';
      setCurrentUserId(userId);

      if (!userId) return;

      const { data: me } = await supabase
        .from('users')
        .select('username, avatar_url')
        .eq('id', userId)
        .single();

      setMyUsername(me?.username || '');
      setMyAvatarUrl(me?.avatar_url || '');

      if (conversationId) {
        await fetchRecipientId(userId);
        await fetchMessages(userId);
        await markMessagesAsSeen(userId);
      }
    };

    init();
  }, [conversationId]);

  // Refresh on focus (helps catch intermittent misses)
  useFocusEffect(
    useCallback(() => {
      refreshBlockStatus();

      if (conversationId && currentUserId) {
        fetchMessages(currentUserId);
        markMessagesAsSeen(currentUserId);
      }
    }, [refreshBlockStatus, conversationId, currentUserId])
  );

  // Refresh on app foreground (helps after closing/reopening app)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const wasBackground = /inactive|background/.test(appState.current);
      appState.current = nextState;

      if (wasBackground && nextState === 'active' && conversationId && currentUserId) {
        fetchMessages(currentUserId);
        markMessagesAsSeen(currentUserId);
      }
    });

    return () => sub.remove();
  }, [conversationId, currentUserId]);

  // Light periodic backfill while chat is open (extra protection for missed first realtime inserts)
  useEffect(() => {
    if (!conversationId || !currentUserId) return;

    const interval = setInterval(() => {
      if (appState.current === 'active') {
        fetchMessages(currentUserId);
        markMessagesAsSeen(currentUserId);
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [conversationId, currentUserId, recipientId]);

  // Realtime subscription
  useEffect(() => {
    if (!conversationId) return;

    let channel: any;

    const subscribe = () => {
      const ch = supabase
        .channel(`conversation-messages-${conversationId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          async (payload) => {
            const newMsg = normalizeMessage(payload.new as any);
            const incomingFromRecipient =
              newMsg.sender_id === recipientId && newMsg.sender_id !== currentUserId;

            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });

            if (incomingFromRecipient) {
              flashIncomingMessage(newMsg.id);
              Vibration.vibrate(15);
              await markMessagesAsSeen();
              await markConversationRead(conversationId as string);
            }

            scrollToBottomSoon();
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const updated = normalizeMessage(payload.new as any);

            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== updated.id) return m;
                return {
                  ...m,
                  ...updated,
                  sender: {
                    ...(m.sender || {}),
                    ...(updated.sender || {}),
                  },
                };
              })
            );
          }
        )
        .subscribe(async (status) => {
          console.log('Realtime status:', status);

          // Backfill immediately after subscribe/reconnect to avoid missing first message race
          if (status === 'SUBSCRIBED' && currentUserId) {
            await fetchMessages(currentUserId);
            await markMessagesAsSeen(currentUserId);
          }
        });

      return ch;
    };

    channel = subscribe();

    // Reconnect guard
    const interval = setInterval(() => {
      if (!channel || channel.state !== 'joined') {
        console.log('Realtime disconnected — reconnecting');
        if (channel) supabase.removeChannel(channel);
        channel = subscribe();
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      if (channel) supabase.removeChannel(channel);
    };
  }, [
    conversationId,
    currentUserId,
    recipientId,
    myAvatarUrl,
    recipientAvatarUrl,
    myUsername,
    recipientName,
  ]);

  const visibleMessages = searchQuery
    ? messages.filter((m) => stripHiddenTokens(m.content)?.toLowerCase().includes(searchQuery.toLowerCase()))
    : messages;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 90}
    >
      
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 2,
          paddingHorizontal: 8,
          marginBottom: 2,
          borderWidth: 0.5,
          borderBottomColor: colors.border,
          backgroundColor: colors.background,
        }}
      >
        {isSearching && (
          <View
            style={{
              position: 'absolute',
              top: 3,
              left: 10,
              right: 10,
              backgroundColor: colors.card,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 6,
              zIndex: 999,
              elevation: 10,
              flexDirection: 'row',
              alignItems: 'center',
              opacity: 0.9,
            }}
          >
            <TextInput
              ref={inputRef}
              style={{
                flex: 1,
                color: colors.text,
                paddingVertical: 6,
              }}
              placeholder="Search messages..."
              placeholderTextColor={colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />

            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                setIsSearching(false);
              }}
            >
              
              <Ionicons name="close" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
        )}

        {menuVisible && (
          <View
            style={{
              position: 'absolute',
              top: 70,
              right: 15,
              backgroundColor: colors.card,
              borderRadius: 10,
              paddingVertical: 8,
              paddingLeft: 10,
              width: 180,
              elevation: 10,
              shadowColor: '#000',
              shadowOpacity: 0.2,
              shadowRadius: 6,
              zIndex: 999,
            }}
          >
            <TouchableOpacity onPress={handleViewProfile} style={{ padding: 12 }}>
              <Text style={{ color: colors.text }}>View Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleSearchConversation} style={{ padding: 12 }}>
              <Text style={{ color: colors.text }}>Search in Conversation</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleBlockUser} style={{ padding: 12 }}>
              <Text style={{ color: isBlockedByMe ? colors.primary : 'red' }}>
                {isBlockedByMe ? 'Unblock User' : 'Block User'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setReportVisible(true)}
              style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center' }}
            >
              <Ionicons name="flag-outline" size={18} color="#DC2626" style={{ marginRight: 8 }} />
              <Text style={{ color: '#DC2626', fontWeight: '700' }}>Report this user</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity
          onPress={() => router.push(from === 'messages' ? '/messages' : '/')}
          style={{ padding: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>

        <Image
          source={{ uri: recipientAvatarUrl || undefined }}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            marginBottom: 2,
            paddingHorizontal: 2,
            marginLeft: 0,
            marginRight: 15,
            backgroundColor: colors.card,
          }}
        />

        <Text
          style={{
            marginRight: 45,
            fontSize: 16,
            fontWeight: '400',
            color: colors.text,
          }}
          numberOfLines={1}
        >
          {recipientName || 'Loading...'}
        </Text>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginLeft: 'auto',
            gap: 10,
          }}
        >
          <Pressable
            disabled={isBlockedByMe || isBlockedByThem}
            onPress={startCall}
            style={{
              width: 35,
              height: 35,
              borderRadius: 17.5,
              backgroundColor:
                isBlockedByMe || isBlockedByThem ? colors.textSecondary : '#583bfa',
              justifyContent: 'center',
              alignItems: 'center',
              shadowColor: '#000',
              shadowOpacity: 0.3,
              shadowRadius: 5,
              elevation: 5,
              opacity: isBlockedByMe || isBlockedByThem ? 0.6 : 1,
            }}
          >
            <Ionicons name="call" size={20} color="white" />
          </Pressable>
          

          <TouchableOpacity onPress={() => setMenuVisible(!menuVisible)} style={{ padding: 6 }}>
            <Ionicons name="ellipsis-vertical" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>
       
      </View>

      {/* Messages */}
<FlatList
  ref={flatListRef}
  data={visibleMessages}
  keyExtractor={(item) => item.id}
  keyboardShouldPersistTaps="handled"
  contentContainerStyle={{ paddingBottom: 120 }}
  onLayout={() => {
  if (initialAutoScrollActiveRef.current) {
    flatListRef.current?.scrollToEnd({ animated: false });
  }
}}   
   onContentSizeChange={() => {
    if (initialAutoScrollActiveRef.current) {
      flatListRef.current?.scrollToEnd({ animated: false });
    

    // Wait one tick so layout is fully committed
    requestAnimationFrame(() => {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 0);
    });
  }
}}
  renderItem={({ item }) => {
    const senderId = item.sender_id;
    const isCurrentUser = senderId === currentUserId;
    const avatarUri = item.sender?.avatar_url ?? null;
    const senderName = isCurrentUser ? 'You' : (item.sender?.username || 'User');
    const visibleText = stripHiddenTokens(item.content);
    const share = getShareMeta(item);
    const isShared = !!share.artworkId;

    const mediaType = getMessageMediaType(item);
    const displayMediaUrl = getDisplayMediaUrl(item);
    const previewMediaUrl = getPreviewMediaUrl(item);

    const isIncomingFlash = !!recentIncomingIds[item.id];

    const liveInviteId =
      (parseHiddenTokens(item?.content)?.LIVE_INVITE as string | undefined) || null;

   const openLive = () => {
  if (!liveInviteId) return;

  let roomName = String(liveInviteId).trim();
  try {
    roomName = decodeURIComponent(roomName);
  } catch {}

  router.push({
    pathname: "/classroom/[room_name]",
    params: { room_name: roomName },
  } as any);
};

    return (
      <View
        style={{
          flexDirection: isCurrentUser ? 'row-reverse' : 'row',
          alignItems: 'center',
          marginHorizontal: 10,
          marginVertical: 4,
        }}
      >
        {avatarUri ? (
          <Image
            source={{ uri: avatarUri }}
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              marginHorizontal: 8,
            }}
          />
        ) : (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              marginHorizontal: 8,
              backgroundColor: colors.card,
            }}
          />
        )}

        {/* BUBBLE_MAX_WIDTH controls this bubble width */}
        <View style={{ maxWidth: BUBBLE_MAX_WIDTH }}>
          {/* ✅ Bubble is pressable for long press actions */}
          <Pressable
            onLongPress={isCurrentUser ? () => handleMessageActions(item.id) : undefined}
            style={{
              padding: 10,
              backgroundColor: colors.card,
              borderRadius: 10,
              borderWidth: isIncomingFlash && !isCurrentUser ? 1.2 : isCurrentUser ? 0.8 : 0.5,
              borderColor: isIncomingFlash && !isCurrentUser ? INCOMING_FLASH_BORDER : colors.border,
              maxWidth: '100%',
            }}
          >
            {/* "NEW" badge */}
            {isIncomingFlash && !isCurrentUser && (
              <View
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: INCOMING_FLASH_COLOR,
                  borderRadius: 999,
                  paddingHorizontal: NEW_BADGE_HPAD,
                  paddingVertical: NEW_BADGE_VPAD,
                  marginBottom: 6,
                }}
              >
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>NEW</Text>
              </View>
            )}

            {/* Shared post header */}
            {isShared && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                {share.ownerAvatar ? (
                  <Image
                    source={{ uri: share.ownerAvatar }}
                    style={{ width: 20, height: 20, borderRadius: 10, marginRight: 6 }}
                  />
                ) : (
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      marginRight: 6,
                      backgroundColor: colors.border,
                    }}
                  />
                )}
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  Shared Post{share.ownerUsername ? ` • @${share.ownerUsername}` : ''}
                </Text>
              </View>
            )}

            {/* Media (image/video) */}
            {!!displayMediaUrl && (
              <TouchableOpacity
                onPress={() => handleMessageMediaPress(item)}
                activeOpacity={0.8}
                style={{ marginBottom: visibleText ? 8 : 0 }}
              >
                {mediaType === 'video' ? (
                  <View
                    style={{
                      width: MEDIA_BUBBLE_WIDTH,
                      height: MEDIA_BUBBLE_HEIGHT,
                      borderRadius: 10,
                      overflow: 'hidden',
                      backgroundColor: '#000',
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    {previewMediaUrl ? (
                      <Image
                        source={{ uri: previewMediaUrl }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="cover"
                      />
                    ) : (
                      <Video
                        source={{ uri: displayMediaUrl }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode={ResizeMode.COVER}
                        isMuted
                        shouldPlay={false}
                        useNativeControls={false}
                      />
                    )}

                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        width: 42,
                        height: 42,
                        borderRadius: 21,
                        backgroundColor: 'rgba(0,0,0,0.55)',
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
                      <Ionicons
                        name={isShared ? 'open-outline' : 'play'}
                        size={22}
                        color="#fff"
                        style={{ marginLeft: isShared ? 0 : 2 }}
                      />
                    </View>

                    {isShared && (
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          bottom: 6,
                          left: 6,
                          right: 6,
                          backgroundColor: 'rgba(0,0,0,0.45)',
                          borderRadius: 8,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                        }}
                      >
                        <Text style={{ color: '#fff', fontSize: 11, fontWeight: '600' }}>
                          Tap to open post
                        </Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={{ position: 'relative' }}>
                    <Image
                      source={{ uri: previewMediaUrl || displayMediaUrl }}
                      style={{
                        width: MEDIA_BUBBLE_WIDTH,
                        height: MEDIA_BUBBLE_HEIGHT,
                        borderRadius: 10,
                      }}
                      resizeMode="cover"
                    />
                    {isShared && (
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          top: 6,
                          right: 6,
                          backgroundColor: 'rgba(0,0,0,0.45)',
                          borderRadius: 999,
                          paddingHorizontal: 7,
                          paddingVertical: 4,
                        }}
                      >
                        <Ionicons name="open-outline" size={14} color="#fff" />
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            )}

            {/* ✅ LIVE INVITE CARD (clickable) */}
            {liveInviteId && (
  <Pressable
    onPress={(e) => {
      (e as any)?.stopPropagation?.();
      openLive();
    }}
    style={{
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 14,
      backgroundColor: 'rgba(255,255,255,0.08)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.14)',
      alignSelf: 'flex-start',
      marginBottom: visibleText ? 8 : 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    }}
  >
    {/* avatar */}
    {avatarUri ? (
      <Image
        source={{ uri: avatarUri }}
        style={{ width: 22, height: 22, borderRadius: 11 }}
      />
    ) : (
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: 'rgba(255,255,255,0.18)',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Ionicons name="person" size={12} color="#fff" />
      </View>
    )}

    <Ionicons name="radio-outline" size={16} color="#fff" />

    <Text style={{ color: '#fff', fontWeight: '900' }}>
      {senderName} shared a live
    </Text>
  </Pressable>
)}
            {!!visibleText && <Text style={{ color: colors.text }}>{renderMessageWithLinks(visibleText)}</Text>}
          </Pressable>

          <Text
            style={{
              fontSize: 10,
              color: colors.textSecondary,
              marginTop: 2,
              alignSelf: isCurrentUser ? 'flex-end' : 'flex-start',
            }}
          >
            {formatTimestamp(item.created_at)}
          </Text>
        </View>
      </View>
    );
  }}
/>

      {/* Input */}
      <View
        style={{
          bottom: 0,
          left: 0,
          right: 0,
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 8,
          paddingHorizontal: 8,
          borderTopWidth: 0.5,
          borderTopColor: colors.border,
          backgroundColor: colors.background,
        }}
      >
        <TouchableOpacity onPress={openCamera} style={styles.iconButton} disabled={isSending}>
          <Ionicons name="camera" size={24} color={isSending ? colors.textSecondary : colors.primary} />
        </TouchableOpacity>

        <TouchableOpacity onPress={openGallery} style={styles.iconButton} disabled={isSending}>
          <Ionicons name="images" size={24} color={isSending ? colors.textSecondary : colors.primary} />
        </TouchableOpacity>

        {selectedMedia ? (
          <View style={{ marginRight: 8, position: 'relative' }}>
            {selectedMedia.type === 'video' ? (
              <View
                style={{
                  width: COMPOSER_PREVIEW_SIZE,
                  height: COMPOSER_PREVIEW_SIZE,
                  borderRadius: 8,
                  overflow: 'hidden',
                  backgroundColor: '#000',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Video
                  source={{ uri: selectedMedia.uri }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode={ResizeMode.COVER}
                  isMuted
                  shouldPlay={false}
                  useNativeControls={false}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Ionicons name="play" size={14} color="#fff" style={{ marginLeft: 1 }} />
                </View>
              </View>
            ) : (
              <Image
                source={{ uri: selectedMedia.uri }}
                style={{ width: COMPOSER_PREVIEW_SIZE, height: COMPOSER_PREVIEW_SIZE, borderRadius: 8 }}
                resizeMode="cover"
              />
            )}

            <TouchableOpacity
              onPress={() => setSelectedMedia(null)}
              style={{
                position: 'absolute',
                top: -6,
                right: -6,
                backgroundColor: 'rgba(0, 0, 0, 0.6)',
                borderRadius: 12,
                width: 24,
                height: 24,
                justifyContent: 'center',
                alignItems: 'center',
              }}
              disabled={isSending}
            >
              <Ionicons name="close" size={16} color="white" />
            </TouchableOpacity>
          </View>
        ) : (
          <TextInput
            ref={!isSearching ? inputRef : undefined}
            style={[
              styles.input,
              {
                flex: 1,
                color: colors.text,
                borderColor: colors.border,
                opacity: isBlockedByMe || isBlockedByThem || isSending ? 0.5 : 1,
              },
            ]}
            value={input}
            onChangeText={setInput}
            placeholder={
              isBlockedByMe
                ? 'You blocked this user'
                : isBlockedByThem
                ? 'This user has blocked you'
                : isSending
                ? 'Sending...'
                : 'Type a message...'
            }
            placeholderTextColor={colors.textSecondary}
            editable={!isBlockedByMe && !isBlockedByThem && !isSending}
          />
        )}

        <TouchableOpacity
          disabled={isSendDisabled}
          onPress={async () => {
            if (isSendDisabled) return;

            try {
              // Edit mode
              if (editingMessageId) {
                await updateMessage(editingMessageId, input);
                setEditingMessageId(null);
                setEditingOriginal('');
                setInput('');
                return;
              }

              // Snapshot composer values, then clear immediately for snappy UI
              const textToSend = input.trim() || null;
              const mediaToSend = selectedMedia;

              setInput('');
              setSelectedMedia(null);
              setIsSending(true);

              const ok = await sendMessageDirect({
                recipient_id: recipientId,
                content: textToSend,
                localMedia: mediaToSend,
              });

              setIsSending(false);

              // If send fails, restore what was in the composer
              if (!ok) {
                if (textToSend) setInput(textToSend);
                if (mediaToSend) setSelectedMedia(mediaToSend);
              }
            } catch (err) {
              console.error('Send/Edit error:', err);
              setIsSending(false);
              Alert.alert('Failed');
            }
          }}
        >
          <Text
            style={{
              color: isSendDisabled ? colors.textSecondary : colors.primary,
              padding: 10,
              fontWeight: 'bold',
            }}
          >
            {editingMessageId ? 'Save' : isSending ? '...' : 'Send'}
          </Text>
        </TouchableOpacity>
      </View>
       <ReportConversationModal
        visible={reportVisible}
        onClose={() => setReportVisible(false)}
        conversationId={conversationId}
        reportedUserId={recipientId}
      />

      {/* Centralized image viewer (images only) */}
      <ImageViewing
        images={viewerImages}
        imageIndex={viewerIndex}
        visible={viewerVisible}
        onRequestClose={() => setViewerVisible(false)}
        swipeToCloseEnabled
        doubleTapToZoomEnabled
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    padding: 10,
    marginRight: 10,
  },
  iconButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
});