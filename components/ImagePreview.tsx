import React from 'react';
import { View, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Video } from 'expo-av';

interface ImagePreviewProps {
  imageUri: string;
  isVideo?: boolean; // optional, auto-detect if not provided
  onRemove: () => void;
  style?: object; // optional for horizontal previews
}

export default function ImagePreview({ imageUri, isVideo, onRemove, style }: ImagePreviewProps) {
const detectedVideo = isVideo ?? imageUri.endsWith('.mp4');

  return (
    <View style={[styles.container, style]}>
      {detectedVideo ? (
        <View>
          <Video
            source={{ uri: imageUri }}
            style={styles.preview}
            resizeMode="cover"
            useNativeControls={false}
            shouldPlay={false}
            isMuted
          />
          <View style={styles.playIconOverlay}>
            <Ionicons name="play-circle" size={48} color="white" />
          </View>
        </View>
      ) : (
        <Image source={{ uri: imageUri }} style={styles.preview} />
      )}
      <TouchableOpacity style={styles.removeButton} onPress={onRemove}>
        <Ionicons name="close-circle" size={24} color="#FF6B6B" />
      </TouchableOpacity>
    </View>
  );
}


const styles = StyleSheet.create({
  container: {
    position: 'relative',
    marginRight: 15,
    borderRadius: 12,
    overflow: 'hidden',
    width: 200, // fixed width for horizontal scroll
    height: 220,
  },
  preview: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  removeButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 20,
    padding: 2,
  },
  playIconOverlay: {
    position: 'absolute',
    top: '40%',
    left: '40%',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
