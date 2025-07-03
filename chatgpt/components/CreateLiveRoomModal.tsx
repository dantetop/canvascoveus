import React, { useState } from 'react';
import { View, Text, TextInput, Modal, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@components/ThemeSettings';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSessionCreated: (roomId: string) => void;
}

export default function CreateLiveRoomModal({ visible, onClose, onSessionCreated }: Props) {
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreateSession = async () => {
    if (!title.trim()) {
      Alert.alert('Missing Title', 'Please enter a session title.');
      return;
    }

    setLoading(true);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      Alert.alert('Auth Error', 'You must be logged in.');
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('live_rooms')
      .insert({
        title,
        description,
        host_id: user.id,
        is_active: true,
      })
      .select()
      .single();

    setLoading(false);

    if (error) {
      Alert.alert('Error', error.message);
    } else if (data) {
      onSessionCreated(data.id);
      setTitle('');
      setDescription('');
      onClose();
    }
  };

  return (
    <Modal animationType="slide" transparent visible={visible}>
      <View style={styles.overlay}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Start a Live Session</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            placeholder="Session Title"
            placeholderTextColor={colors.text + '99'}
            value={title}
            onChangeText={setTitle}
          />

          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            placeholder="Description (optional)"
            placeholderTextColor={colors.text + '99'}
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.primary }]}
            onPress={handleCreateSession}
            disabled={loading}
          >
            <Text style={styles.buttonText}>{loading ? 'Starting...' : 'Start Live'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#0008',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modal: {
    padding: 20,
    borderRadius: 16,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
  },
  input: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
  },
  button: {
    marginTop: 24,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
});
