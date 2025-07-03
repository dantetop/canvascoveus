import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Camera, CameraType } from 'expo-camera';

interface CameraViewProps {
  onStartLive: () => void;
  onClose: () => void;
}

export default function CameraView({ onStartLive, onClose }: CameraViewProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isLive, setIsLive] = useState(false);
  const cameraRef = useRef<Camera>(null);

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      const audioStatus = await Camera.requestMicrophonePermissionsAsync();
      setHasPermission(status === 'granted' && audioStatus.status === 'granted');
    })();
  }, []);

  const startCountdown = () => {
    setCountdown(5);
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          setCountdown(null);
          setIsLive(true);
          setIsRecording(true);
          onStartLive();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleStartLive = () => {
    if (!hasPermission) {
      Alert.alert('Permission Required', 'Camera and microphone permissions are required for live streaming.');
      return;
    }
    startCountdown();
  };

  const handleStopLive = () => {
    setIsRecording(false);
    setIsLive(false);
    Alert.alert('Live Stream Ended', 'Your live stream has been stopped.');
  };

  if (hasPermission === null) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Live Stream</Text>
          <View style={styles.placeholder} />
        </View>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Requesting permissions...</Text>
        </View>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Live Stream</Text>
          <View style={styles.placeholder} />
        </View>
        <View style={styles.permissionContainer}>
          <Ionicons name="camera-outline" size={64} color="#666" />
          <Text style={styles.permissionText}>Camera Permission Required</Text>
          <Text style={styles.permissionSubtext}>Please enable camera and microphone access in settings</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Ionicons name="close" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Live Stream</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.cameraContainer}>
        <View style={styles.cameraPreview}>
          <Camera
            ref={cameraRef}
            style={styles.camera}
            type={CameraType.front}
          />
          {countdown && (
            <View style={styles.countdownOverlay}>
              <Text style={styles.countdownText}>{countdown}</Text>
              <Text style={styles.countdownLabel}>Starting in...</Text>
            </View>
          )}
          {isLive && (
            <View style={styles.recordingIndicator}>
              <View style={styles.recordingDot} />
              <Text style={styles.recordingText}>LIVE</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.controls}>
        {!isRecording ? (
          <TouchableOpacity style={styles.liveButton} onPress={handleStartLive} disabled={countdown !== null}>
            <Ionicons name="radio" size={24} color="#fff" />
            <Text style={styles.liveButtonText}>
              {countdown ? 'Starting...' : 'Start Live Stream'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.stopButton} onPress={handleStopLive}>
            <Ionicons name="stop" size={24} color="#fff" />
            <Text style={styles.stopButtonText}>Stop Live Stream</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingTop: 50 },
  closeButton: { padding: 5 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '600' },
  placeholder: { width: 34 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#fff', fontSize: 16 },
  cameraContainer: { flex: 1, margin: 20, borderRadius: 15, overflow: 'hidden' },
  cameraPreview: { flex: 1, position: 'relative' },
  camera: { flex: 1 },
  countdownOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  countdownText: { color: '#fff', fontSize: 72, fontWeight: 'bold' },
  countdownLabel: { color: '#fff', fontSize: 18, marginTop: 10 },
  recordingIndicator: { position: 'absolute', top: 20, left: 20, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 0, 0, 0.8)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15 },
  recordingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff', marginRight: 5 },
  recordingText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  permissionContainer: { flex: 1, backgroundColor: '#111', justifyContent: 'center', alignItems: 'center', margin: 20, borderRadius: 15 },
  permissionText: { color: '#666', fontSize: 18, fontWeight: '600', marginTop: 15 },
  permissionSubtext: { color: '#444', fontSize: 14, marginTop: 5, textAlign: 'center', paddingHorizontal: 20 },
  controls: { padding: 20 },
  liveButton: { backgroundColor: '#FF4444', borderRadius: 25, padding: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  liveButtonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  stopButton: { backgroundColor: '#666', borderRadius: 25, padding: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  stopButtonText: { color: '#fff', fontSize: 18, fontWeight: '600' }
});