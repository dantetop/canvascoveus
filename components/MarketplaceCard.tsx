import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';
import ClickableSellerInfo from '@components/ClickableSellerInfo';
import { Video } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import ImageViewing from 'react-native-image-viewing';

interface MarketplaceCardProps {
  item: {
    userid: string;
    user_id: string;
    id: string;
    title: string;
    description: string;
    price: number;
    media_url: string;
    image_url?: string;
    users?: {
      username: string;
      avatar_url?: string;
    };
  };
  isVisible?: boolean;
}

export default function MarketplaceCard({ item, isVisible }: MarketplaceCardProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const videoRef = useRef<Video>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isViewerVisible, setIsViewerVisible] = useState(false);

  const isVideo = item.media_url?.endsWith('.mp4');

  const handlePlayPause = async () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      await videoRef.current.pauseAsync();
      setIsPlaying(false);
    } else {
      await videoRef.current.playAsync();
      setIsPlaying(true);
    }
  };

  const handleMessageSeller = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    const senderId = sessionData?.session?.user.id;
    const recipientId = item.user_id;

    if (!token || !senderId || !recipientId) {
      return Alert.alert('Error', 'Missing user info.');
    }

    try {
      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.conversationFunction, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          participant1_id: senderId,
          participant2_id: recipientId,
        }),
      });

      const result = await response.json();

      if (result.conversation_id) {
        router.push(`/conversation/${result.conversation_id}`);
      } else {
        Alert.alert('Error', 'Failed to start conversation');
      }
    } catch (err) {
      Alert.alert('Error', 'Something went wrong.');
      console.error(err);
    }
  };

  useEffect(() => {
    if (!isVisible && videoRef.current) {
      videoRef.current.pauseAsync().catch(() => {});
      videoRef.current.unloadAsync().catch((err) =>
        console.warn('Failed to unload video:', err)
      );
    } else if (isVisible && isVideo && videoRef.current) {
      videoRef.current.loadAsync(
        { uri: item.media_url },
        { shouldPlay: false, isLooping: true },
        false
      ).catch((err) => console.warn('Failed to reload video:', err));
    }
  }, [isVisible]);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {isVideo ? (
        <View style={styles.videoContainer}>
          <Video
            ref={videoRef}
            source={{ uri: item.media_url }}
            style={styles.video}
            useNativeControls
            resizeMode="cover"
            isLooping
          />
          {!isPlaying && (
            <TouchableOpacity style={styles.playButton} onPress={handlePlayPause}>
              <Ionicons name="play-circle" size={40} color="white" />
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <>
          <TouchableOpacity onPress={() => setIsViewerVisible(true)}>
            <Image
              source={{ uri: item.image_url || item.media_url || `https://picsum.photos/200/150?item=${item.id}` }}
              style={styles.image}
            />
          </TouchableOpacity>

          <ImageViewing
            images={[{ uri: item.image_url || item.media_url }]}
            imageIndex={0}
            visible={isViewerVisible}
            onRequestClose={() => setIsViewerVisible(false)}
            swipeToCloseEnabled
            doubleTapToZoomEnabled
          />
        </>
      )}

      <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
        {item.title}
      </Text>

      <Text style={[styles.price, { color: colors.primary }]}>
        ${item.price.toFixed(2)}
      </Text>

      <TouchableOpacity onPress={() => router.push(`/usermarketprofile/${item.user_id}`)}>
        <ClickableSellerInfo
          userId={item.user_id}
          username={item.users?.username}
          avatarUrl={item.users?.avatar_url}
        />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleMessageSeller}
        style={[styles.messageButton, { backgroundColor: colors.primary }]}
      >
        <Text style={styles.messageText}>Message</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexBasis: '48%',
    marginBottom: 12,
    borderRadius: 10,
    padding: 10,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: 100,
    borderRadius: 6,
    marginBottom: 8,
  },
  videoContainer: {
    position: 'relative',
    width: '100%',
    height: 100,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 8,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  playButton: {
    position: 'absolute',
    top: '35%',
    left: '35%',
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 50,
    padding: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
  },
  price: {
    fontSize: 13,
    marginTop: 2,
    marginBottom: 4,
  },
  messageButton: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    marginTop: 8,
  },
  messageText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
