import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Pressable,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';

interface CommentModalProps {
  visible: boolean;
  onClose: () => void;
  artworkId: string;
  onCommentPosted?: () => void;
}

interface CommentUser {
  username: string;
  avatar_url?: string | null;
}

interface Comment {
  id: string;
  content: string;
  user_id: string;
  created_at: string;
  parent_id: string | null;
  users?: CommentUser | CommentUser[] | null;
}

const AVATAR_FALLBACK = 'https://cdn-icons-png.flaticon.com/512/149/149071.png';

const formatTimestamp = (iso: string) => {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const getUserObj = (users: Comment['users']): CommentUser | null => {
  if (!users) return null;
  if (Array.isArray(users)) return users[0] ?? null;
  return users;
};

const CommentText: React.FC<{ text: string; style?: any; colors: any }> = ({ text, style, colors }) => {
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;

  const handlePress = async (url: string) => {
    const formattedUrl = url.startsWith('http') ? url : `https://${url}`;
    try {
      const supported = await Linking.canOpenURL(formattedUrl);
      if (!supported) {
        Alert.alert('Cannot open this link');
        return;
      }
      await Linking.openURL(formattedUrl);
    } catch (err) {
      console.error(err);
      Alert.alert('Failed to open link');
    }
  };

  const segments = text.split(urlRegex);

  return (
    <Text style={style}>
      {segments.map((segment, idx) => {
        const isUrl = /^https?:\/\/[^\s]+$/i.test(segment) || /^www\.[^\s]+$/i.test(segment);
        if (!isUrl) return <React.Fragment key={idx}>{segment}</React.Fragment>;

        return (
          <Text
            key={idx}
            onPress={() => handlePress(segment)}
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
          >
            {segment}
          </Text>
        );
      })}
    </Text>
  );
};

export default function CommentModal({
  visible,
  onClose,
  artworkId,
  onCommentPosted,
}: CommentModalProps) {
  const { colors } = useTheme();

  const [comments, setComments] = useState<Comment[]>([]);
  const [repliesByParent, setRepliesByParent] = useState<Record<string, Comment[]>>({});
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});

  const [newComment, setNewComment] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyingToUser, setReplyingToUser] = useState<string | null>(null);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [loading, setLoading] = useState(true);

  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    let mounted = true;

    const fetchUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (mounted) setCurrentUserId(user?.id ?? null);
    };

    fetchUser();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    fetchComments();
  }, [artworkId, visible]);

  const fetchComments = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('comments')
      .select('id, content, user_id, created_at, parent_id, users ( username, avatar_url )')
      .eq('artwork_id', artworkId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('❌ Error fetching comments:', error.message);
      setLoading(false);
      return;
    }

    const all = (data || []) as Comment[];
    const topLevel = all.filter((c) => !c.parent_id);

    const groupedReplies: Record<string, Comment[]> = {};
    for (const c of all) {
      if (!c.parent_id) continue;
      if (!groupedReplies[c.parent_id]) groupedReplies[c.parent_id] = [];
      groupedReplies[c.parent_id].push(c);
    }

    setComments(topLevel);
    setRepliesByParent(groupedReplies);
    setLoading(false);

    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: false });
    });
  };

  const clearComposerState = () => {
    setEditingId(null);
    setReplyToId(null);
    setReplyingToUser(null);
    setNewComment('');
  };

  const handleSend = async () => {
    const trimmed = newComment.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!user || userError) {
        console.error('User fetch error:', userError);
        Alert.alert('Error', 'Could not identify current user.');
        setIsSending(false);
        return;
      }

      const { data: profile } = await supabase
        .from('users')
        .select('username, avatar_url')
        .eq('id', user.id)
        .single();

      // EDIT MODE
      if (editingId) {
        const commentToEdit =
          comments.find((c) => c.id === editingId) ||
          Object.values(repliesByParent)
            .flat()
            .find((c) => c.id === editingId);

        if (!commentToEdit || commentToEdit.user_id !== currentUserId) {
          Alert.alert('Error', 'You can only edit your own comments.');
          clearComposerState();
          setIsSending(false);
          return;
        }

        const { error: updErr } = await supabase
          .from('comments')
          .update({ content: trimmed })
          .eq('id', editingId);

        if (updErr) {
          Alert.alert('Update failed', updErr.message);
          setIsSending(false);
          return;
        }

        if (commentToEdit.parent_id) {
          setRepliesByParent((prev) => ({
            ...prev,
            [commentToEdit.parent_id as string]: (prev[commentToEdit.parent_id as string] || []).map((c) =>
              c.id === editingId ? { ...c, content: trimmed } : c
            ),
          }));
        } else {
          setComments((prev) => prev.map((c) => (c.id === editingId ? { ...c, content: trimmed } : c)));
        }

        clearComposerState();
        setIsSending(false);
        return;
      }

      // POST / REPLY MODE (optimistic)
      const tempId = `temp_${Date.now()}`;
      const optimistic: Comment = {
        id: tempId,
        content: trimmed,
        user_id: user.id,
        created_at: new Date().toISOString(),
        parent_id: replyToId,
        users: {
          username: profile?.username || 'You',
          avatar_url: profile?.avatar_url || '',
        },
      };

      if (replyToId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [replyToId]: [...(prev[replyToId] || []), optimistic],
        }));
        setExpandedReplies((prev) => ({ ...prev, [replyToId]: true }));
      } else {
        setComments((prev) => [...prev, optimistic]);
      }

      const localReplyToId = replyToId;
      clearComposerState();

      const { data: inserted, error: insErr } = await supabase
        .from('comments')
        .insert({
          artwork_id: artworkId,
          content: trimmed,
          parent_id: localReplyToId,
          user_id: user.id,
        })
        .select('id, content, user_id, created_at, parent_id, users ( username, avatar_url )')
        .single();

      if (insErr || !inserted) {
        console.error('Insert error:', insErr?.message);
        Alert.alert('Failed to post comment', insErr?.message || 'Unknown error');
        await fetchComments();
        setIsSending(false);
        return;
      }

      const realRow = inserted as Comment;

      if (realRow.parent_id) {
        setRepliesByParent((prev) => ({
          ...prev,
          [realRow.parent_id as string]: (prev[realRow.parent_id as string] || []).map((c) =>
            c.id === tempId ? realRow : c
          ),
        }));
      } else {
        setComments((prev) => prev.map((c) => (c.id === tempId ? realRow : c)));
      }

      onCommentPosted?.();

      // Send notification (skip if commenting on your own post)
      const { data: artwork, error: artworkError } = await supabase
        .from('artworks')
        .select('user_id')
        .eq('id', artworkId)
        .single();

      if (!artworkError && artwork?.user_id && artwork.user_id !== user.id) {
        const { error: notifError } = await supabase.functions.invoke('send_notification', {
          body: {
            type: realRow.parent_id ? 'reply' : 'comment',
            sender_id: user.id,
            recipient_id: artwork.user_id,
            message: realRow.parent_id
              ? `${profile?.username || 'Someone'} replied to your comment`
              : `${profile?.username || 'Someone'} commented on your post`,
            artwork_id: artworkId,
          },
        });

        if (notifError) {
          console.error('Failed to send notification:', notifError.message);
        }
      }
    } catch (e: any) {
      console.error('Comment send failed:', e);
      Alert.alert('Error', e?.message || 'Something went wrong.');
      await fetchComments();
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    // optimistic UI remove
    setComments((prev) => prev.filter((c) => c.id !== id));

    setRepliesByParent((prev) => {
      const next: Record<string, Comment[]> = {};
      for (const [pid, arr] of Object.entries(prev)) {
        next[pid] = arr.filter((c) => c.id !== id);
      }
      delete next[id]; // deleting a parent -> remove its replies bucket
      return next;
    });

    try {
      const { error: delKidsErr } = await supabase.from('comments').delete().eq('parent_id', id);
      if (delKidsErr) console.log('Delete replies error:', delKidsErr);

      const { error, count } = await supabase.from('comments').delete({ count: 'exact' }).eq('id', id);

      if (error) throw error;

      if (!count) {
        await fetchComments();
        return;
      }

      await fetchComments();
    } catch (e: any) {
      console.log('Delete failed:', e);
      Alert.alert('Delete failed', e?.message || 'Could not delete comment');
      await fetchComments();
    }
  };

  const handleEdit = (id: string, content: string) => {
    setEditingId(id);
    setReplyToId(null);
    setReplyingToUser(null);
    setNewComment(content);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleReply = (id: string, username?: string) => {
    setEditingId(null);
    setReplyToId(id);
    setReplyingToUser(username || null);
    setExpandedReplies((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const toggleReplies = (parentId: string) => {
    setExpandedReplies((prev) => ({ ...prev, [parentId]: !prev[parentId] }));
  };

  const renderReplies = (parentId: string) => {
    const replies = repliesByParent[parentId] || [];
    if (!expandedReplies[parentId]) return null;

    return replies.map((reply) => {
      const isMine = reply.user_id === currentUserId;
      const replyUser = getUserObj(reply.users);

      return (
        <View key={reply.id} style={[styles.replyItem, { borderColor: colors.border }]}>
          <Image source={{ uri: replyUser?.avatar_url || AVATAR_FALLBACK }} style={styles.avatar} />

          <View style={{ flex: 1 }}>
            <View style={styles.rowTop}>
              <Text style={[styles.username, { color: colors.text }]}>{replyUser?.username || 'Unknown'}</Text>
              <Text style={[styles.timeText, { color: colors.textSecondary }]}>
                {formatTimestamp(reply.created_at)}
              </Text>
            </View>

            <CommentText text={reply.content} style={[styles.commentText, { color: colors.text }]} colors={colors} />

            <View style={styles.actionRow}>
              {isMine && (
                <Pressable onPress={() => handleEdit(reply.id, reply.content)} hitSlop={10}>
                  <Text style={[styles.actionText, { color: colors.primary }]}>Edit</Text>
                </Pressable>
              )}

              {isMine && (
                <Pressable
                  onPress={() =>
                    Alert.alert('Delete Reply', 'Are you sure?', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => handleDelete(reply.id) },
                    ])
                  }
                  hitSlop={10}
                >
                  <Text style={[styles.actionText, { color: '#ff4d4f' }]}>Delete</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      );
    });
  };

  const renderComment = (comment: Comment) => {
    const isMine = comment.user_id === currentUserId;
    const repliesCount = (repliesByParent[comment.id] || []).length;
    const isOpen = !!expandedReplies[comment.id];
    const commentUser = getUserObj(comment.users);

    return (
      <View key={comment.id} style={[styles.commentItem, { borderColor: colors.border }]}>
        <Image source={{ uri: commentUser?.avatar_url || AVATAR_FALLBACK }} style={styles.avatar} />

        <View style={{ flex: 1 }}>
          <View style={styles.rowTop}>
            <Text style={[styles.username, { color: colors.text }]}>{commentUser?.username || 'Unknown'}</Text>
            <Text style={[styles.timeText, { color: colors.textSecondary }]}>
              {formatTimestamp(comment.created_at)}
            </Text>
          </View>

          <CommentText text={comment.content} style={[styles.commentText, { color: colors.text }]} colors={colors} />

          <View style={styles.actionRow}>
            <Pressable onPress={() => handleReply(comment.id, commentUser?.username)} hitSlop={10}>
              <Text style={[styles.actionText, { color: colors.primary }]}>Reply</Text>
            </Pressable>

            {isMine && (
              <Pressable onPress={() => handleEdit(comment.id, comment.content)} hitSlop={10}>
                <Text style={[styles.actionText, { color: colors.primary }]}>Edit</Text>
              </Pressable>
            )}

            {isMine && (
              <Pressable
                onPress={() =>
                  Alert.alert('Delete Comment', 'Are you sure?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => handleDelete(comment.id) },
                  ])
                }
                hitSlop={10}
              >
                <Text style={[styles.actionText, { color: '#ff4d4f' }]}>Delete</Text>
              </Pressable>
            )}

            {repliesCount > 0 && (
              <Pressable onPress={() => toggleReplies(comment.id)} hitSlop={10}>
                <Text style={[styles.actionText, { color: colors.textSecondary }]}>
                  {isOpen ? 'Hide replies' : `View replies (${repliesCount})`}
                </Text>
              </Pressable>
            )}
          </View>

          {renderReplies(comment.id)}
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      transparent={false}
      presentationStyle="fullScreen"
    >
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <TouchableOpacity onPress={onClose} hitSlop={10} style={styles.headerSide}>
            <Text style={[styles.closeText, { color: colors.primary }]}>Close</Text>
          </TouchableOpacity>

          <Text style={[styles.title, { color: colors.text }]}>Comments</Text>

          <View style={styles.headerSide} />
        </View>

        <KeyboardAvoidingView
              style={{ flex: 1, backgroundColor: colors.background }}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
            >
          <ScrollView
            ref={scrollRef}
            style={[styles.commentList, { backgroundColor: colors.background }]}
            contentContainerStyle={{ paddingBottom: 12 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {loading ? (
              <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 24 }} />
            ) : comments.length === 0 ? (
              <Text style={{ textAlign: 'center', marginTop: 24, color: colors.text }}>No comments yet.</Text>
            ) : (
              comments.map(renderComment)
            )}
          </ScrollView>

          <View style={[styles.inputRow, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
            <View style={{ flex: 1 }}>
              {replyingToUser && (
                <Text style={{ fontSize: 13, marginBottom: 6, color: colors.text }}>
                  Replying to @{replyingToUser}{' '}
                  <Text
                    style={{ color: '#ff4d4f', fontWeight: '700' }}
                    onPress={() => {
                      setReplyToId(null);
                      setReplyingToUser(null);
                    }}
                  >
                    ✕
                  </Text>
                </Text>
              )}

              {editingId && (
                <Text style={{ fontSize: 13, marginBottom: 6, color: colors.textSecondary }}>
                  Editing comment{' '}
                  <Text
                    style={{ color: '#ff4d4f', fontWeight: '700' }}
                    onPress={() => {
                      setEditingId(null);
                      setNewComment('');
                    }}
                  >
                    Cancel
                  </Text>
                </Text>
              )}

              <TextInput
                ref={inputRef}
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                  },
                ]}
                multiline
                numberOfLines={3}
                placeholder={editingId ? 'Edit your comment...' : 'Add a comment...'}
                placeholderTextColor={colors.textSecondary}
                value={newComment}
                onChangeText={setNewComment}
                blurOnSubmit={false}
                textAlignVertical="top"
              />
            </View>

            <Pressable
              onPress={handleSend}
              disabled={isSending || newComment.trim().length === 0}
              style={({ pressed }) => ({
                backgroundColor: newComment.trim().length > 0 ? colors.primary : 'transparent',
                paddingHorizontal: 12,
                paddingVertical: 12,
                borderRadius: 10,
                opacity: pressed ? 0.85 : isSending ? 0.7 : 1,
                marginLeft: 8,
                minWidth: 64,
                alignItems: 'center',
              })}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>
                {isSending ? '...' : editingId ? 'Update' : 'Send'}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    height: 52,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },

  headerSide: {
    width: 64,
    justifyContent: 'center',
  },

  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },

  closeText: {
    fontSize: 16,
    fontWeight: '600',
  },

  commentList: { flex: 1 },

  commentItem: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 0.5,
    flexDirection: 'row',
  },

  replyItem: {
    paddingVertical: 10,
    paddingLeft: 20,
    paddingRight: 10,
    borderBottomWidth: 0.5,
    flexDirection: 'row',
    marginTop: 6,
  },

  rowTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 3,
  },

  username: {
    fontWeight: '700',
    fontSize: 14,
    marginRight: 8,
    flexShrink: 1,
  },

  timeText: {
    fontSize: 11,
  },

  commentText: {
    fontSize: 14,
    marginVertical: 2,
    lineHeight: 19,
  },

  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 6,
  },

  actionText: {
    fontSize: 13,
    fontWeight: '700',
    marginRight: 12,
    marginBottom: 4,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
  },

  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
    minHeight: 44,
    maxHeight: 120,
  },

  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
    marginTop: 2,
  },
});