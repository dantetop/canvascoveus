import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, TextInput, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';

interface Reply {
  id: string;
  content: string;
  user_id: string;
  users: { username: string; avatar_url?: string };
  created_at: string;
}

interface ReplySectionProps {
  commentId: string;
  onReplyCount?: (count: number) => void;
}

export default function ReplySection({ commentId, onReplyCount }: ReplySectionProps) {
  const [replies, setReplies] = useState<Reply[]>([]);
  const [newReply, setNewReply] = useState('');
  const [showReplies, setShowReplies] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    getCurrentUser();
    if (showReplies) fetchReplies();
  }, [showReplies]);

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user);
  };

  const fetchReplies = async () => {
    const { data, error } = await supabase
      .from('replies')
      .select('*, users(username, avatar_url)')
      .eq('comment_id', commentId)
      .order('created_at', { ascending: true });
    if (data) {
      setReplies(data);
      onReplyCount?.(data.length);
    }
  };

  const handlePostReply = async () => {
    if (!newReply.trim() || !currentUser) return;
    const { error } = await supabase.from('replies').insert({
      content: newReply.trim(),
      comment_id: commentId,
      user_id: currentUser.id,
    });
    if (!error) {
      setNewReply('');
      fetchReplies();
    }
  };

  const handleDeleteReply = async (replyId: string) => {
    Alert.alert('Delete Reply', 'Are you sure you want to delete this reply?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('replies').delete().eq('id', replyId);
          if (!error) fetchReplies();
        }
      }
    ]);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => setShowReplies(!showReplies)}>
        <Text style={styles.toggle}>{showReplies ? 'Hide Replies' : 'View Replies'}</Text>
      </TouchableOpacity>

      {showReplies && (
        <View style={styles.replyContainer}>
          {replies.map((reply) => (
            <View key={reply.id} style={styles.replyItem}>
              <View style={styles.replyHeader}>
                <Text style={styles.username}>{reply.users?.username || 'User'}</Text>
                <Text style={styles.timestamp}>{new Date(reply.created_at).toLocaleString()}</Text>
              </View>
              <View style={styles.replyContentRow}>
                <Text style={styles.replyText}>{reply.content}</Text>
                {currentUser?.id === reply.user_id && (
                  <TouchableOpacity onPress={() => handleDeleteReply(reply.id)}>
                    <Ionicons name="trash" size={16} color="red" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}

          <View style={styles.inputRow}>
            <TextInput
              value={newReply}
              onChangeText={setNewReply}
              placeholder="Write a reply..."
              style={styles.input}
              placeholderTextColor="#888"
            />
            <TouchableOpacity onPress={handlePostReply} style={styles.sendButton}>
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 6,
  },
  toggle: {
    color: '#4a90e2',
    fontSize: 13,
  },
  replyContainer: {
    marginTop: 6,
    paddingLeft: 10,
  },
  replyItem: {
    marginBottom: 8,
    padding: 8,
    backgroundColor: '#f2f2f2',
    borderRadius: 6,
  },
  replyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  replyContentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  username: {
    fontWeight: 'bold',
    fontSize: 12,
  },
  timestamp: {
    fontSize: 10,
    color: '#777',
  },
  replyText: {
    fontSize: 13,
    flex: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#eee',
    padding: 8,
    borderRadius: 16,
    marginRight: 8,
  },
  sendButton: {
    backgroundColor: '#4a90e2',
    padding: 8,
    borderRadius: 16,
  },
});
