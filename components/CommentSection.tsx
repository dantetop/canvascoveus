import React, { useState, useEffect, useRef } from 'react'; 
import { View, Text, TouchableOpacity, TextInput, Alert, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import ReplySection from './ReplySection';

interface Comment {
  id: string;
  content: string;
  user_id: string;
  users: { username: string; avatar_url?: string };
  created_at: string;
}

interface CommentSectionProps {
  artworkId: string;
}

export default function CommentSection({ artworkId }: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isPosting, setIsPosting] = useState(false);
  const [showInput, setShowInput] = useState(true);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    getCurrentUser();
    fetchComments();
  }, []);

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user);
  };

  const fetchComments = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/5e3872e8-f19c-4b8e-8313-aef14cd3be88',
        {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`
          },
          body: JSON.stringify({ artworkId, action: 'get' })
        }
      );
      const data = await response.json();
      setComments(data.comments || []);
    } catch (error) {
      console.error('Error fetching comments:', error);
    }
  };

  const addComment = async () => {
    if (!newComment.trim() || !currentUser || isPosting) return;

    setIsPosting(true);
    const commentText = newComment.trim();
    setNewComment('');
    setShowInput(false);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      const response = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/5e3872e8-f19c-4b8e-8313-aef14cd3be88',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`
          },
          body: JSON.stringify({
            artworkId,
            content: commentText,
            userId: currentUser.id,
            action: 'add'
          })
        }
      );

      const data = await response.json();
      console.log('Comment created response:', data);

      if (data.success && data.comment) {
        const newAddedComment: Comment = {
          id: data.comment.id || Date.now().toString(), // fallback if no ID returned
          content: commentText,
          user_id: currentUser.id,
          users: { username: currentUser.user_metadata?.username || 'You' },
          created_at: new Date().toISOString()
        };

        setComments(prev => [newAddedComment, ...prev]);
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else {
        Alert.alert('Error', 'Failed to add comment');
      }
    } catch (error) {
      console.error('Error adding comment:', error);
      Alert.alert('Error', 'Failed to add comment');
    } finally {
      setIsPosting(false);
    }
  };

  const deleteComment = async (commentId: string) => {
    if (!currentUser) return;

    Alert.alert(
      'Delete Comment',
      'Are you sure you want to delete this comment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { data: { session } } = await supabase.auth.getSession();
              const response = await fetch(
                'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/5e3872e8-f19c-4b8e-8313-aef14cd3be88',
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session?.access_token}`
                  },
                  body: JSON.stringify({
                    commentId,
                    userId: currentUser.id,
                    action: 'delete'
                  })
                }
              );

              const data = await response.json();
              if (data.success) {
                setComments(prev => prev.filter(c => c.id !== commentId));
              } else {
                Alert.alert('Error', 'Failed to delete comment');
              }
            } catch (error) {
              console.error('Error deleting comment:', error);
              Alert.alert('Error', 'Failed to delete comment');
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      {currentUser && showInput && (
        <View style={styles.addCommentContainer}>
          <TextInput
            style={styles.commentInput}
            value={newComment}
            onChangeText={setNewComment}
            placeholder="Add a comment..."
            placeholderTextColor="#666"
            multiline
            editable={!isPosting}
          />
          <TouchableOpacity
            style={[styles.postButton, (!newComment.trim() || isPosting) && styles.disabledButton]}
            onPress={addComment}
            disabled={!newComment.trim() || isPosting}
          >
            <Text style={styles.postButtonText}>{isPosting ? 'Posting...' : 'Post'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {currentUser && !showInput && (
        <TouchableOpacity onPress={() => setShowInput(true)} style={styles.reopenButton}>
          <Text style={styles.reopenText}>Add another comment</Text>
        </TouchableOpacity>
      )}

      <ScrollView ref={scrollRef} style={styles.scrollContainer} showsVerticalScrollIndicator={true}>
        {comments.map((comment) => (
          <View key={comment.id} style={styles.commentContainer}>
            <View style={styles.commentHeader}>
              <Text style={styles.username}>{comment.users?.username || 'User'}</Text>
              {currentUser?.id === comment.user_id && (
                <TouchableOpacity onPress={() => deleteComment(comment.id)}>
                  <Ionicons name="trash-outline" size={16} color="#666" />
                </TouchableOpacity>
              )}
            </View>
            <Text style={styles.commentText}>{comment.content}</Text>
            <ReplySection commentId={comment.id} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#111', maxHeight: 400 },
  addCommentContainer: {
    padding: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  commentInput: {
    flex: 1,
    backgroundColor: '#222',
    color: '#fff',
    padding: 8,
    borderRadius: 8,
    marginRight: 8,
    maxHeight: 80,
  },
  postButton: {
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  disabledButton: {
    opacity: 0.5,
  },
  postButtonText: {
    color: '#000',
    fontWeight: 'bold',
    fontSize: 12,
  },
  reopenButton: {
    padding: 10,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  reopenText: {
    color: '#FF6B6B',
    fontSize: 13,
    fontWeight: '500',
  },
  scrollContainer: { flex: 1 },
  commentContainer: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  commentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  username: {
    color: '#FF6B6B',
    fontSize: 12,
    fontWeight: 'bold',
  },
  commentText: {
    color: '#fff',
    fontSize: 14,
    marginBottom: 8,
  },
});
