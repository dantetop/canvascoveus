import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, ScrollView, Button, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { supabase } from '@/lib/supabase';

interface CommentSectionProps {
  artworkId: string;
}

interface Comment {
  id: string;
  content: string;
  user_id: string;
  created_at: string;
  parent_id?: string;
  users?: {
    username: string;
  };
}

export default function CommentSection({ artworkId }: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    fetchComments();
  }, [artworkId]);

  const fetchComments = async () => {
    const { data, error } = await supabase
      .from('comments')
      .select('id, content, user_id, created_at, parent_id, users ( username )')
      .eq('post_id', artworkId)
      .order('created_at', { ascending: true });

    if (!error && data) {
      setComments(data);
      scrollRef.current?.scrollToEnd({ animated: true });
    }
  };

  const handleSend = async () => {
    if (!newComment.trim()) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (editingId) {
      const { error } = await supabase
        .from('comments')
        .update({ content: newComment.trim() })
        .eq('id', editingId);

      if (!error) {
        setEditingId(null);
        setNewComment('');
        fetchComments();
      }
    } else {
      const { error } = await supabase.from('comments').insert({
        post_id: artworkId,
        user_id: user.id,
        content: newComment.trim(),
        parent_id: replyingTo || null,
      });

      if (!error) {
        const postAuthor = await supabase
          .from('posts')
          .select('user_id')
          .eq('id', artworkId)
          .single();

        if (postAuthor.data && postAuthor.data.user_id !== user.id) {
          await supabase.from('notifications').insert({
            user_id: postAuthor.data.user_id,
            type: replyingTo ? 'reply' : 'comment',
            content: newComment.trim(),
            seen: false,
          });
        }

        setNewComment('');
        setReplyingTo(null);
        fetchComments();
      }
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

  const renderComment = (comment: Comment, isReply = false) => {
    return (
      <View key={comment.id} style={[styles.commentItem, isReply && styles.replyItem]}>
        <Text style={styles.username}>{comment.users?.username || 'Unknown'}:</Text>
        <Text style={styles.commentText}>{comment.content}</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity onPress={() => handleEdit(comment.id, comment.content)}>
            <Text style={styles.actionText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleDelete(comment.id)}>
            <Text style={styles.actionText}>Delete</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setReplyingTo(comment.id)}>
            <Text style={styles.actionText}>Reply</Text>
          </TouchableOpacity>
        </View>
        {comments
          .filter((c) => c.parent_id === comment.id)
          .map((reply) => renderComment(reply, true))}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <ScrollView ref={scrollRef} style={styles.commentList} contentContainerStyle={{ paddingBottom: 10 }}>
        {comments.filter(c => !c.parent_id).map(comment => renderComment(comment))}
      </ScrollView>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder={editingId ? 'Edit your comment...' : replyingTo ? 'Reply to comment...' : 'Add a comment...'}
          value={newComment}
          onChangeText={setNewComment}
        />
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
    paddingLeft: 20,
    backgroundColor: '#f9f9f9',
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

