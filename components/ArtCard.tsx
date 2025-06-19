import React, { useState, useEffect } from 'react';
import { View, Image, Text, TouchableOpacity, StyleSheet, Alert, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import { useRouter } from 'expo-router';
import ClickableUserInfo from './ClickableUserInfo';
import CommentSection from './CommentSection';

interface ArtCardProps {
  id?: string;
  image?: string;
  title?: string;
  artist?: string;
  artistId?: string;
  artistAvatar?: string;
  likes?: number;
  description?: string;
  onPress?: () => void;
  artwork?: any; // For backward compatibility
}

export default function ArtCard({ 
  id, 
  image, 
  title, 
  artist, 
  artistId, 
  artistAvatar, 
  likes, 
  description,
  onPress,
  artwork
}: ArtCardProps) {
  const router = useRouter();
  
  // Handle both prop formats
  const artworkId = id || artwork?.id;
  const imageUrl = image || artwork?.image_url;
  const artworkTitle = title || artwork?.title;
  const artistName = artist || artwork?.users?.username || 'Unknown Artist';
  const artistUserId = artistId || artwork?.user_id;
  const artistAvatarUrl = artistAvatar || artwork?.users?.avatar_url;
  const likesCount = likes || artwork?.likes_count || 0;
  const artworkDescription = description || artwork?.description;
  
  const [currentLikes, setCurrentLikes] = useState(likesCount);
  const [isLiked, setIsLiked] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(0);

  useEffect(() => {
    if (artworkId) {
      fetchLikeStatus();
      fetchCommentCount();
    }
  }, [artworkId]);

  const fetchLikeStatus = async () => {
    if (!artworkId) return;
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { count } = await supabase
        .from('artwork_likes')
        .select('*', { count: 'exact' })
        .eq('artwork_id', artworkId);
      
      setCurrentLikes(count || 0);

      const { data: userLike } = await supabase
        .from('artwork_likes')
        .select('id')
        .eq('artwork_id', artworkId)
        .eq('user_id', user.id)
        .single();
      
      setIsLiked(!!userLike);
    } catch (error) {
      console.error('Error fetching like status:', error);
    }
  };

  const fetchCommentCount = async () => {
    if (!artworkId) return;
    
    try {
      const { count } = await supabase
        .from('comments')
        .select('*', { count: 'exact' })
        .eq('artwork_id', artworkId);
      
      setCommentCount(count || 0);
    } catch (error) {
      console.error('Error fetching comment count:', error);
    }
  };

  const handleLike = async () => {
    if (isLiking || !artworkId) return;
    
    setIsLiking(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Error', 'Please login first');
        return;
      }

      const { data: session } = await supabase.auth.getSession();
      if (!session.session?.access_token) {
        Alert.alert('Error', 'Authentication required');
        return;
      }

      const response = await fetch(
        'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/1f313663-63b1-4c92-ac1d-6e7b054a41fc',
        {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.session.access_token}`
          },
          body: JSON.stringify({ artworkId, userId: user.id })
        }
      );
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! status: ${response.status}, body: ${errorText}`);
      }
      
      const data = await response.json();
      if (data.success) {
        setCurrentLikes(data.likeCount);
        setIsLiked(data.isLiked);
      }
    } catch (error) {
      console.error('Error updating likes:', error);
      Alert.alert('Error', 'Unable to update like');
    } finally {
      setIsLiking(false);
    }
  };

  const handleShare = async () => {
    try {
      const shareUrl = `https://art-social-app.com/artwork/${artworkId}`;
      const shareText = `Check out "${artworkTitle}" by ${artistName}! ${shareUrl}`;
      
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        Alert.alert('Copied!', 'Share link copied to clipboard');
      } else {
        Linking.openURL(`mailto:?subject=Check out this artwork&body=${encodeURIComponent(shareText)}`);
      }
    } catch (error) {
      console.error('Error sharing:', error);
      Alert.alert('Error', 'Unable to share at this time');
    }
  };

  const handleImagePress = () => {
    if (onPress) {
      onPress();
    } else if (artistUserId) {
      router.push(`/user-profile?userId=${artistUserId}`);
    }
  };

  // Don't render if missing essential data
  if (!artworkId || !imageUrl) {
    return null;
  }

  return (
    <View style={styles.card}>
      <View style={styles.userHeader}>
        <ClickableUserInfo 
          userId={artistUserId || ''}
          username={artistName}
          avatarUrl={artistAvatarUrl}
          size={32}
        />
      </View>
      
      <TouchableOpacity onPress={handleImagePress}>
        <Image source={{ uri: imageUrl }} style={styles.image} />
      </TouchableOpacity>
      
      <View style={styles.content}>
        <Text style={styles.title}>{artworkTitle}</Text>
        <Text style={styles.artistName}>by {artistName}</Text>
        {artworkDescription && (
          <Text style={styles.description}>{artworkDescription}</Text>
        )}
        
        <View style={styles.actions}>
          <TouchableOpacity 
            style={[styles.actionButton, isLiked && styles.likedButton]} 
            onPress={handleLike}
            disabled={isLiking}
          >
            <Ionicons 
              name={isLiked ? "heart" : "heart-outline"} 
              size={20} 
              color={isLiked ? "#fff" : "#FF6B6B"} 
            />
            <Text style={[styles.actionText, isLiked && styles.likedText]}>{currentLikes}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton} onPress={() => setShowComments(!showComments)}>
            <Ionicons name="chatbubble-outline" size={20} color="#FF6B6B" />
            <Text style={styles.actionText}>{commentCount}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
            <Ionicons name="share-outline" size={20} color="#FF6B6B" />
          </TouchableOpacity>
        </View>
      </View>
      
      {showComments && artworkId && (
        <CommentSection artworkId={artworkId} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 20, borderRadius: 15, overflow: 'hidden', backgroundColor: '#1a1a1a' },
  userHeader: { padding: 12, backgroundColor: '#1a1a1a' },
  image: { width: '100%', height: 250, resizeMode: 'cover' },
  content: { padding: 15, gap: 8 },
  title: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  artistName: { color: '#FF6B6B', fontSize: 14, fontWeight: '600' },
  description: { color: '#ccc', fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  actionButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,107,107,0.2)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 15, gap: 4 },
  likedButton: { backgroundColor: '#FF6B6B' },
  actionText: { color: '#FF6B6B', fontSize: 12, fontWeight: 'bold' },
  likedText: { color: '#fff' }
});