import React, { useState, useEffect } from 'react';
import { View, Image, Text, TouchableOpacity, StyleSheet, Alert, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';
import ClickableUserInfo from './ClickableUserInfo';
import CommentSection from './CommentSection';
import { useTheme } from '@components/ThemeSettings';
import { User } from '@supabase/supabase-js';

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
  artwork?: any;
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
  artwork,
}: ArtCardProps) {
  const router = useRouter();
  const { colors } = useTheme();

  const artworkId = id || artwork?.id;
  const imageUrl = image || artwork?.image_url;
  const artworkTitle = title || artwork?.title;
  const artistName = artist || artwork?.users?.username || 'Unknown Artist';
  const artistAvatarUrl = artistAvatar || artwork?.users?.avatar_url;
  const artistUserId = artistId || artwork?.user_id;
  const likesCount = likes || artwork?.likes_count || 0;
  const artworkDescription = description || artwork?.description;

  const [currentLikes, setCurrentLikes] = useState(likesCount);
  const [isLiked, setIsLiked] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) console.error('Error fetching user:', error);
      else setUser(data.user);
    };
    fetchUser();
  }, []);

  useEffect(() => {
  if (user && artworkId) {
    fetchLikeStatus();
    fetchBookmarkStatus();
    fetchCommentCount();
  }
}, [user, artworkId]);

const fetchLikeStatus = async () => {
  try {
    const { data, count, error } = await supabase
      .from('artwork_likes')
      .select('user_id', { count: 'exact' })
      .eq('artwork_id', artworkId);

    if (error) {
      console.error('Error fetching likes:', error);
      return;
    }

    setCurrentLikes(count || 0);

    const liked = data?.some((like) => like.user_id === user?.id);
    setIsLiked(liked);
  } catch (err) {
    console.error('Error fetching like status:', err);
  }
};


  const fetchBookmarkStatus = async () => {
    if (!user || !artworkId) return;
    try {
      const { data: existing } = await supabase
        .from('bookmarks')
        .select('id')
        .eq('post_id', artworkId)
        .eq('user_id', user.id)
        .maybeSingle();

      setIsBookmarked(!!existing);
    } catch (error) {
      console.error('Error fetching bookmark status:', error);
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
  if (isLiking || !artworkId || !user) return;
  setIsLiking(true);

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const response = await fetch(SUPABASE_EDGE_FUNCTIONS.likeFunction, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`, // ✅ include token
      },
      body: JSON.stringify({
        artworkId,
      }),
    });

    const result = await response.json();
    console.log('LIKE RESPONSE:', result);

    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Unable to update like');
    }

    setIsLiked(result.isLiked);
    setCurrentLikes(result.likeCount);
  } catch (err) {
    console.error('LIKE ERROR:', err.message);
  } finally {
    setIsLiking(false);
  }
};

const handleBookmark = async () => {
  if (!user || !artworkId) return;

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const response = await fetch(SUPABASE_EDGE_FUNCTIONS.bookmarkFunction, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        postId: artworkId,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      console.error('Bookmark toggle failed:', result.error);
      Alert.alert('Error', 'Unable to update bookmark');
      return;
    }

    setIsBookmarked(result.bookmarked);
  } catch (err) {
    console.error('Bookmark error:', err);
    Alert.alert('Error', 'Unexpected error while bookmarking');
  }
};



  const handleDeletePost = async () => {
    Alert.alert('Delete Post', 'Are you sure you want to delete this post?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase
              .from('artworks')
              .delete()
              .eq('id', artworkId)
              .eq('user_id', user?.id);
            if (error) {
              console.error('Delete error:', error);
              Alert.alert('Error', 'Failed to delete post');
            } else {
              Alert.alert('Deleted', 'Post removed successfully');
            }
          } catch (err) {
            console.error('Delete post error:', err);
            Alert.alert('Error', 'Unexpected error');
          }
        },
      },
    ]);
  };

  const handleShare = async () => {
    try {
      const shareUrl = `https://art-social-app.com/artwork/${artworkId}`;
      const shareText = `Check out "${artworkTitle}" by ${artistName}! ${shareUrl}`;

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        Alert.alert('Copied!', 'Share link copied to clipboard');
      } else {
        Linking.openURL(
          `mailto:?subject=Check out this artwork&body=${encodeURIComponent(shareText)}`
        );
      }
    } catch (error) {
      console.error('Error sharing:', error);
      Alert.alert('Error', 'Unable to share at this time');
    }
  };

  const handleImagePress = () => {
    if (onPress) onPress();
    else if (artistUserId) router.push(`/user-profile?userId=${artistUserId}`);
  };

  const fallbackImage = 'https://placehold.co/600x400?text=No+Image';

  if (!artworkId) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={[styles.userHeader, { backgroundColor: colors.card }]}>
        <ClickableUserInfo
          userId={artistUserId || ''}
          username={artistName}
          avatarUrl={artistAvatarUrl}
          size={32}
        />
      </View>

      <TouchableOpacity onPress={handleImagePress}>
        <Image source={{ uri: imageUrl || fallbackImage }} style={styles.image} />
      </TouchableOpacity>

      <View style={styles.content}>
  <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} ellipsizeMode="tail">
    {artworkTitle}
  </Text>

  <Text style={[styles.artistName]} numberOfLines={1} ellipsizeMode="tail">
    by {artistName}
  </Text>

  {artwork?.users?.is_pro && (
    <View style={styles.proBadge}>
      <Text style={styles.proText}>PRO</Text>
    </View>
  )}

  {artworkDescription ? (
    <Text
      numberOfLines={3}
      ellipsizeMode="tail"
      style={[styles.description, { color: colors.textSecondary }]}
    >
      {artworkDescription}
    </Text>
  ) : null}

  <View style={styles.actionsRow}>
    <View style={styles.leftActions}>
      <TouchableOpacity style={[styles.actionButton, isLiked && styles.likedButton]} onPress={handleLike} disabled={isLiking}>
        <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={20} color={isLiked ? '#fff' : colors.primary} />
        <Text style={[styles.actionText, isLiked && styles.likedText]}>{currentLikes}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={() => setShowComments(!showComments)}>
        <Ionicons name="chatbubble-outline" size={20} color={colors.primary} />
        <Text style={styles.actionText}>{commentCount}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
        <Ionicons name="share-outline" size={20} color={colors.primary} />
      </TouchableOpacity>
    </View>

    <View style={styles.rightActions}>
      <TouchableOpacity style={styles.actionButton} onPress={handleBookmark}>
        <Ionicons name={isBookmarked ? 'bookmark' : 'bookmark-outline'} size={20} color={colors.primary} />
      </TouchableOpacity>

      {user?.id === artistUserId && (
        <TouchableOpacity style={styles.actionButton} onPress={handleDeletePost}>
          <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
        </TouchableOpacity>
      )}
    </View>
  </View>

     </View>
      {showComments && artworkId && <CommentSection artworkId={artworkId} />}
    </View>
  );
}

const styles = StyleSheet.create({
  proBadge: {
  backgroundColor: '#FFD700',
  padding: 4,
  borderRadius: 4,
  alignSelf: 'flex-start',
},
proText: {
  fontWeight: 'bold',
  color: '#000',
  fontSize: 12,
},
  card: {
    marginBottom: 20,
    borderRadius: 15,
    overflow: 'hidden',
  },
  userHeader: {
    padding: 12,
  },
  image: {
    width: '100%',
    height: 250,
    resizeMode: 'cover',
  },
  content: {
    padding: 15,
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  artistName: {
    color: '#FF6B6B',
    fontSize: 14,
    fontWeight: '600',
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,107,107,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 15,
    gap: 4,
  },
  likedButton: {
    backgroundColor: '#FF6B6B',
  },
  actionText: {
    color: '#FF6B6B',
    fontSize: 12,
    fontWeight: 'bold',
  },
  likedText: {
    color: '#fff',
  },
  bookmarkButton: {
    alignSelf: 'flex-end',
    marginTop: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 10,
  },
  leftActions: {
    flexDirection: 'row',
    gap: 10,
  },
  rightActions: {
    flexDirection: 'row',
    gap: 10,
  },
});
