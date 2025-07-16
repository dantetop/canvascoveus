import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Button,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';

interface CommentSectionProps {
  artworkId: string;
}

interface Comment {
  id: string;
  content: string;
  user_id: string;
  created_at: string;
  parent_id: string | null;
  users?: {
    username: string;
  };
}

export default function CommentSection({ artworkId }: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [repliesByParent, setRepliesByParent] = useState<{ [parentId: string]: Comment[] }>({});
  const [newComment, setNewComment] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyingToUser, setReplyingToUser] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    fetchComments();
  }, [artworkId]);

  const fetchComments = async () => {
    const { data, error } = await supabase
      .from('comments')
      .select('id, content, user_id, created_at, parent_id, users ( username )')
      .eq('artwork_id', artworkId)
      .order('created_at', { ascending: true });

    if (!error && data) {
      const topLevel = data.filter((c) => !c.parent_id);
      const groupedReplies: { [parentId: string]: Comment[] } = {};
      data.forEach((c) => {
        if (c.parent_id) {
          if (!groupedReplies[c.parent_id]) groupedReplies[c.parent_id] = [];
          groupedReplies[c.parent_id].push(c);
        }
      });
      setComments(topLevel);
      setRepliesByParent(groupedReplies);
      scrollRef.current?.scrollToEnd({ animated: true });
    }
  };

  const handleSend = async () => {
    if (!newComment.trim()) return;

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (!user || userError) {
      console.error('User fetch error:', userError);
      return;
    }

    if (editingId) {
      const { error } = await supabase
        .from('comments')
        .update({ content: newComment.trim() })
        .eq('id', editingId);

      if (error) {
        console.error('Update comment error:', error);
      } else {
        setEditingId(null);
        setNewComment('');
        fetchComments();
      }
    } else {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.commentFunction, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          artwork_id: artworkId,
          content: newComment.trim(),
          parent_id: replyToId,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        console.error('Edge function error:', result?.error);
        return;
      }

      const postAuthor = await supabase
        .from('artworks')
        .select('user_id')
        .eq('id', artworkId)
        .single();

      if (postAuthor.data && postAuthor.data.user_id !== user.id) {
        await supabase.from('notifications').insert({
          user_id: postAuthor.data.user_id,
          type: 'comment',
          content: newComment.trim(),
          seen: false,
        });
      }

      setReplyToId(null);
      setReplyingToUser(null);
      setNewComment('');
      fetchComments();
    }
  };

  const handleDelete = async (id: string) => {
    await supabase.from('comments').delete().eq('id', id);
    fetchComments();
  };

  const handleEdit = (id: string, content: string) => {
    setEditingId(id);
    setNewComment(content);
  };

  const handleReply = (id: string, username?: string) => {
    setReplyToId(id);
    setReplyingToUser(username || null);
  };

  const renderReplies = (parentId: string) => {
    return repliesByParent[parentId]?.map((reply) => (
      <View key={reply.id} style={styles.replyItem}>
        <Text style={styles.username}>{reply.users?.username || 'Unknown'}:</Text>
        <Text style={styles.commentText}>{reply.content}</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity onPress={() => handleEdit(reply.id, reply.content)}>
            <Text style={styles.actionText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleDelete(reply.id)}>
            <Text style={styles.actionText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    ));
  };

  const renderComment = (comment: Comment) => (
    <View key={comment.id} style={styles.commentItem}>
      <Text style={styles.username}>{comment.users?.username || 'Unknown'}:</Text>
      <Text style={styles.commentText}>{comment.content}</Text>
      <View style={styles.actionRow}>
        <TouchableOpacity onPress={() => handleEdit(comment.id, comment.content)}>
          <Text style={styles.actionText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleReply(comment.id, comment.users?.username)}>
          <Text style={styles.actionText}>Reply</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleDelete(comment.id)}>
          <Text style={styles.actionText}>Delete</Text>
        </TouchableOpacity>
      </View>
      {renderReplies(comment.id)}
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView ref={scrollRef} style={styles.commentList} contentContainerStyle={{ paddingBottom: 10 }}>
        {comments.map(renderComment)}
      </ScrollView>
      <View style={styles.inputRow}>
        <View style={{ flex: 1 }}>
          {replyingToUser && (
            <Text style={{ fontSize: 12, marginBottom: 2 }}>
              Replying to @{replyingToUser}{' '}
              <Text
                style={{ color: 'red' }}
                onPress={() => {
                  setReplyToId(null);
                  setReplyingToUser(null);
                }}
              >
                ✕
              </Text>
            </Text>
          )}
          <TextInput
            style={styles.input}
            placeholder={editingId ? 'Edit your comment...' : 'Add a comment...'}
            value={newComment}
            onChangeText={setNewComment}
          />
        </View>
        <Button title={editingId ? 'Update' : 'Send'} onPress={handleSend} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  commentList: {
    maxHeight: 250,
  },
  commentItem: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 0.5,
    borderColor: '#ddd',
  },
  replyItem: {
    paddingVertical: 6,
    paddingLeft: 20,
    paddingRight: 10,
    borderBottomWidth: 0.5,
    borderColor: '#eee',
  },
  username: {
    fontWeight: 'bold',
    fontSize: 13,
  },
  commentText: {
    fontSize: 14,
    marginVertical: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionText: {
    fontSize: 12,
    color: '#4a90e2',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#ccc',
    padding: 8,
  },
  input: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: 8,
    marginRight: 8,
  },
});
