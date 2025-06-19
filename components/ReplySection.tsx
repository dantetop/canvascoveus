import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, TextInput, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';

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
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/0408d8eb-1712-4f66-8216-7df7919e1b84',
        {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`
          },
          body: JSON.stringify({ commentId, action: 'get' })
        }
      );
      const data = await response.json();
      setReplies(data.replies || []);
      onReplyCount?.(data.replies?.length || 0);
    } catch (error) {
      console.error('Error fetching replies:', error);
    }
  };

  const addReply = async () => {
    if (!newReply.trim() || !currentUser) return;
    
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/0408d8eb-1712-4f66-8216-7df7919e1b84',
        {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`
          },
          body: JSON.stringify({ 
            commentId, 
            userId: currentUser.id, 
            content: newReply.trim(),
            action: 'add'
          })
        }
      );
      
      const data = await response.json();
      if (data.reply) {
        setReplies(prev => [...prev, data.reply]);
        setNewReply('');
        onReplyCount?.(replies.length + 1);
      }
    } catch (error) {
      console.error('Error adding reply:', error);
    }
  };

  const deleteReply = async (replyId: string) => {
    if (!currentUser) return;
    
    Alert.alert(
      'Delete Reply',
      'Are you sure you want to delete this reply?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { data: { session } } = await supabase.auth.getSession();
              const response = await fetch(
                'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/0408d8eb-1712-4f66-8216-7df7919e1b84',
                {
                  method: 'POST',
                  headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session?.access_token}`
                  },
                  body: JSON.stringify({ 
                    replyId, 
                    userId: currentUser.id,
                    action: 'delete'
                  })
                }
              );
              
              const data = await response.json();
              if (data.success) {
                setReplies(prev => prev.filter(r => r.id !== replyId));
                onReplyCount?.(replies.length - 1);
              } else {
                Alert.alert('Error', 'Failed to delete reply');
              }
            } catch (error) {
              console.error('Error deleting reply:', error);
              Alert.alert('Error', 'Failed to delete reply');
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity 
        style={styles.toggleButton} 
        onPress={() => setShowReplies(!showReplies)}
      >
        <Text style={styles.toggleText}>
          {showReplies ? 'Hide' : 'Show'} replies ({replies.length})
        </Text>
        <Ionicons 
          name={showReplies ? 'chevron-up' : 'chevron-down'} 
          size={16} 
          color="#666" 
        />
      </TouchableOpacity>

      {showReplies && (
        <View style={styles.repliesContainer}>
          {replies.map((reply) => (
            <View key={reply.id} style={styles.replyContainer}>
              <View style={styles.replyHeader}>
                <Text style={styles.username}>{reply.users?.username || 'User'}</Text>
                {currentUser?.id === reply.user_id && (
                  <TouchableOpacity onPress={() => deleteReply(reply.id)}>
                    <Ionicons name="trash-outline" size={14} color="#666" />
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.replyText}>{reply.content}</Text>
            </View>
          ))}
          
          {currentUser && (
            <View style={styles.addReplyContainer}>
              <TextInput
                style={styles.replyInput}
                placeholder="Add a reply..."
                placeholderTextColor="#666"
                value={newReply}
                onChangeText={setNewReply}
              />
              <TouchableOpacity 
                style={[styles.addButton, !newReply.trim() && styles.disabledButton]} 
                onPress={addReply}
                disabled={!newReply.trim()}
              >
                <Ionicons name="send" size={14} color={newReply.trim() ? "#000" : "#666"} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 8 },
  toggleButton: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  toggleText: { color: '#666', fontSize: 12, marginRight: 4 },
  repliesContainer: { marginLeft: 16, marginTop: 8 },
  replyContainer: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#222' },
  replyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  username: { color: '#FF6B6B', fontSize: 11, fontWeight: 'bold' },
  replyText: { color: '#fff', fontSize: 12 },
  addReplyContainer: { flexDirection: 'row', marginTop: 8, alignItems: 'center' },
  replyInput: { flex: 1, backgroundColor: '#222', borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6, color: '#fff', fontSize: 12 },
  addButton: { backgroundColor: '#FF6B6B', borderRadius: 12, padding: 6, marginLeft: 6 },
  disabledButton: { backgroundColor: '#333' }
});