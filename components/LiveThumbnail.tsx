import React from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface LiveThumbnailProps {
  roomName: string;
  hostUid?: number;
  avatar?: string;
  fullscreen?: boolean;
  isLocked?: boolean; // new prop to show lock overlay
}

const fallbackImage = ''; // optional

export default function LiveThumbnail({
  avatar,
  fullscreen = false,
  isLocked = false,
}: LiveThumbnailProps) {
  return (
    <View style={fullscreen ? styles.fullscreen : styles.avatarContainer}>
      <Image
        source={{ uri: avatar || fallbackImage }}
        style={fullscreen ? styles.fullImage : styles.avatarImage}
        resizeMode="cover"
      />

      {/* Live badge */}
      <View style={styles.overlay}>
        <Text style={styles.liveText}>🔴 LIVE NOW</Text>
      </View>

      {/* Lock overlay */}
      {isLocked && (
        <View style={styles.lockOverlay}>
          <Ionicons name="lock-closed" size={24} color="#fff" />
          <Text style={styles.lockText}>Access Key Required</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    overflow: 'hidden',
    backgroundColor: '#111',
    position: 'relative',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  fullscreen: {
    height: 300,
    backgroundColor: '#111',
    borderRadius: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  fullImage: {
    ...StyleSheet.absoluteFillObject,
  },
  overlay: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(255, 0, 0, 0.8)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  liveText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 10,
  },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 40,
  },
  lockText: {
    color: '#fff',
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
  },
});
