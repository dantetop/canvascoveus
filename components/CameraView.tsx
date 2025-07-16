import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { supabase } from 'lib/supabase';

interface CameraViewProps {
  liveRoomId: string;
  onClose: () => void;
}

export default function CameraView({ liveRoomId, onClose }: CameraViewProps) {
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(false);

  const startLive = async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('live_rooms')
        .update({ is_live: true })
        .eq('id', liveRoomId)
        .eq('user_id', user.id);

      if (error) throw error;

      setIsLive(true);
      // TODO: Add your LiveKit start streaming logic here
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to start live stream.');
    } finally {
      setLoading(false);
    }
  };

  const stopLive = async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error } = await supabase
        .from('live_rooms')
        .update({ is_live: false })
        .eq('id', liveRoomId)
        .eq('user_id', user.id);

      if (error) throw error;

      setIsLive(false);
      // TODO: Add your LiveKit stop streaming logic here
      onClose();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to stop live stream.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (isLive) {
        // Cleanup live flag if component unmounts while live
        supabase
          .from('live_rooms')
          .update({ is_live: false })
          .eq('id', liveRoomId);
      }
    };
  }, [isLive, liveRoomId]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{isLive ? 'Live Streaming...' : 'Ready to Go Live'}</Text>
      {loading && <ActivityIndicator size="large" color="#FF6B6B" />}
      {!isLive ? (
        <Button title="Start Live" onPress={startLive} disabled={loading} />
      ) : (
        <Button title="Stop Live" onPress={stopLive} disabled={loading} />
      )}
      <Button title="Close" onPress={onClose} disabled={loading} color="#999" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', justifyContent: 'center', padding: 20 },
  title: { color: '#fff', fontSize: 24, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
});
