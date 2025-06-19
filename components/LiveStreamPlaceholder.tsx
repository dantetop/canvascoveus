import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CameraView from './CameraView';

interface LiveStreamPlaceholderProps {
  onStartLive: () => void;
}

export default function LiveStreamPlaceholder({ onStartLive }: LiveStreamPlaceholderProps) {
  const [showCamera, setShowCamera] = useState(false);

  const handleStartLive = () => {
    setShowCamera(true);
  };

  const handleCloseCamera = () => {
    setShowCamera(false);
  };

  const handleLiveStreamStart = () => {
    onStartLive();
    setShowCamera(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.cameraPlaceholder}>
        <Ionicons name="videocam" size={64} color="#666" />
        <Text style={styles.placeholderText}>Camera Preview</Text>
        <Text style={styles.subText}>Live streaming will appear here</Text>
      </View>
      
      <View style={styles.controls}>
        <TouchableOpacity style={styles.liveButton} onPress={handleStartLive}>
          <Ionicons name="radio" size={24} color="#fff" />
          <Text style={styles.liveButtonText}>Start Live Stream</Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={showCamera}
        animationType="slide"
        presentationStyle="fullScreen"
      >
        <CameraView
          onStartLive={handleLiveStreamStart}
          onClose={handleCloseCamera}
        />
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#111',
    margin: 20,
    borderRadius: 15,
  },
  placeholderText: {
    color: '#666',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 15,
  },
  subText: {
    color: '#444',
    fontSize: 14,
    marginTop: 5,
  },
  controls: {
    padding: 20,
  },
  liveButton: {
    backgroundColor: '#FF4444',
    borderRadius: 25,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  liveButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});