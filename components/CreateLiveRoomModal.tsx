import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import * as Clipboard from 'expo-clipboard';

type StreamMode = 'classroom' | 'social';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSessionCreated: (roomId: string) => void;
}

export default function CreateLiveRoomModal({
  visible,
  onClose,
  onSessionCreated,
}: Props) {
  const { colors } = useTheme();
  const router = useRouter();

  const [mode, setMode] = useState<StreamMode>('social');

  // Shared
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Classroom-only
  const [roomName, setRoomName] = useState('');
  const [duration, setDuration] = useState('');
  const [isPaid, setIsPaid] = useState(false);
  const [price, setPrice] = useState('');
  const [accessKey, setAccessKey] = useState('');

  const [loading, setLoading] = useState(false);

  const isClassroom = mode === 'classroom';

  const ctaText = useMemo(
    () => (isClassroom ? 'Start a Classroom Stream' : 'Start a Live Stream'),
    [isClassroom]
  );

  const generateAccessKey = (length = 12) => {
    const chars =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let key = '';
    for (let i = 0; i < length; i++) {
      key += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return key;
  };

  const copyToClipboard = async () => {
    if (!accessKey) return;
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(accessKey);
      } else {
        await Clipboard.setStringAsync(accessKey);
      }
      Alert.alert('Copied', 'Access key copied to clipboard!');
    } catch {
      Alert.alert('Error', 'Could not copy to clipboard.');
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setRoomName('');
    setDuration('');
    setIsPaid(false);
    setPrice('');
    setAccessKey('');
    setMode('social');
  };

  const validate = () => {
    if (!title.trim()) {
      Alert.alert(
        'Missing Field',
        isClassroom ? 'Classroom Name is required.' : 'Name is required.'
      );
      return false;
    }

    if (isClassroom) {
      if (!roomName.trim()) {
        Alert.alert('Missing Field', 'Teacher (no spaces) is required.');
        return false;
      }
      if (!duration.trim() || Number(duration) <= 0) {
        Alert.alert('Invalid Duration', 'Please enter a duration in minutes.');
        return false;
      }
      if (isPaid && (!price.trim() || Number(price) <= 0)) {
        Alert.alert('Invalid Price', 'Please enter a valid price.');
        return false;
      }
      if (isPaid && !accessKey) {
        Alert.alert('No Access Key', 'Please generate an access key.');
        return false;
      }
    }

    return true;
  };

  const handleCreate = async () => {
    if (!validate()) return;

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

    // Build insert payload WITHOUT stream_mode
    const payload: any = {
      title: title.trim(),
      description: description?.trim() || null,
      host_id: user.id,
      is_active: true,
    };

    if (isClassroom) {
      payload.duration = parseInt(duration, 10);
      payload.room_name = roomName.trim();
      payload.is_paid = isPaid;
      payload.price = isPaid ? Number(price) : 0;
      payload.access_key = isPaid ? accessKey : null;
    } else {
      // Social: only needs name; description optional; no duration / paid / free
      payload.duration = null;
      payload.room_name = '';
      payload.is_paid = false;
      payload.price = 0;
      payload.access_key = null;
    }

    const { data, error } = await supabase
      .from('live_rooms')
      .insert(payload)
      .select()
      .single();

    if (error || !data) {
      Alert.alert('Error', error?.message || 'Failed to create stream.');
      setLoading(false);
      return;
    }

    onClose();
    onSessionCreated(data.id);

    // Routing behavior
    if (isClassroom) {
      router.push(`/host/${roomName.trim()}`);
    } else {
      router.push(`/host/${data.id}`);
    }

    resetForm();
    setLoading(false);
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modal, { backgroundColor: colors.background }]}
        >
          <ScrollView
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 18 }}
          >
            {/* Header */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.text }]}>
                Start a live stream
              </Text>

              <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Tabs */}
            <View style={[styles.tabs, { borderColor: colors.border }]}>
              <TouchableOpacity
                onPress={() => setMode('social')}
                style={[
                  styles.tab,
                  mode === 'social' && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={{
                    color: mode === 'social' ? colors.background : colors.text,
                    fontWeight: '700',
                  }}
                >
                  Social
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setMode('classroom')}
                style={[
                  styles.tab,
                  mode === 'classroom' && { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  style={{
                    color:
                      mode === 'classroom' ? colors.background : colors.text,
                    fontWeight: '700',
                  }}
                >
                  Classroom
                </Text>
              </TouchableOpacity>
            </View>

            {/* Name */}
            <TextInput
              style={[
                styles.input,
                { borderColor: colors.border, color: colors.text },
              ]}
              placeholder={isClassroom ? 'Classroom Name' : 'Stream Name'}
              placeholderTextColor={colors.textSecondary}
              value={title}
              onChangeText={setTitle}
              returnKeyType="next"
            />

            {/* Classroom-only */}
            {isClassroom && (
              <>
                <TextInput
                  style={[
                    styles.input,
                    { borderColor: colors.border, color: colors.text },
                  ]}
                  placeholder="Teacher (no spaces)"
                  placeholderTextColor={colors.textSecondary}
                  value={roomName}
                  onChangeText={(t) => setRoomName(t.replace(/\s+/g, ''))}
                  autoCapitalize="none"
                />

                <View
                  style={[
                    styles.input,
                    {
                      borderColor: colors.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 12,
                    },
                  ]}
                >
                  <TextInput
                    style={{
                      flex: 1,
                      color: colors.text,
                      fontSize: 16,
                      paddingVertical: 0,
                    }}
                    placeholder="Duration"
                    placeholderTextColor={colors.textSecondary}
                    value={duration}
                    onChangeText={(text) => {
                      const numeric = text.replace(/[^0-9]/g, '');
                      setDuration(numeric);
                    }}
                    keyboardType="numeric"
                  />
                  <Text
                    style={{
                      color: colors.textSecondary,
                      marginLeft: 8,
                      fontSize: 16,
                    }}
                  >
                    minutes
                  </Text>
                </View>
              </>
            )}

            {/* Optional description (both) */}
            <TextInput
              style={[
                styles.input,
                {
                  borderColor: colors.border,
                  color: colors.text,
                  minHeight: 90,
                  textAlignVertical: 'top',
                },
              ]}
              placeholder="Description (optional)"
              placeholderTextColor={colors.textSecondary}
              value={description}
              onChangeText={setDescription}
              multiline
            />

            {/* Classroom-only: Paid/Free */}
            {isClassroom && (
              <View style={{ marginTop: 16 }}>
                <Text style={{ color: colors.text, marginBottom: 8 }}>
                  Session Type
                </Text>

                <View style={[styles.toggleRow, { borderColor: colors.border }]}>
                  <TouchableOpacity
                    onPress={() => setIsPaid(false)}
                    style={[
                      styles.toggleOption,
                      !isPaid && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={{
                        color: !isPaid ? colors.background : colors.text,
                        fontWeight: '700',
                      }}
                    >
                      Free
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setIsPaid(true)}
                    style={[
                      styles.toggleOption,
                      isPaid && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={{
                        color: isPaid ? colors.background : colors.text,
                        fontWeight: '700',
                      }}
                    >
                      Paid
                    </Text>
                  </TouchableOpacity>
                </View>

                {isPaid && (
                  <>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          borderColor: colors.border,
                          color: colors.text,
                          marginTop: 12,
                        },
                      ]}
                      placeholder="Price in USD"
                      placeholderTextColor={colors.textSecondary}
                      value={price}
                      onChangeText={(t) => setPrice(t.replace(/[^0-9.]/g, ''))}
                      keyboardType="numeric"
                    />

                    <TouchableOpacity
                      style={[
                        styles.button,
                        { backgroundColor: colors.primary, marginTop: 12 },
                      ]}
                      onPress={() => setAccessKey(generateAccessKey())}
                    >
                      <Text style={styles.buttonText}>
                        {accessKey ? `Key: ${accessKey}   🔄` : 'Generate Access Key'}
                      </Text>
                    </TouchableOpacity>

                    {accessKey && (
                      <TouchableOpacity
                        style={[
                          styles.button,
                          { backgroundColor: colors.primary, marginTop: 8 },
                        ]}
                        onPress={copyToClipboard}
                      >
                        <Text style={styles.buttonText}>Copy Access Key</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </View>
            )}

            {/* CTA */}
            <TouchableOpacity
              style={[
                styles.button,
                { backgroundColor: colors.primary, marginTop: 16 },
              ]}
              onPress={handleCreate}
              disabled={loading}
            >
              <Text style={styles.buttonText}>
                {loading ? 'Starting...' : ctaText}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#0008',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modal: {
    maxHeight: '85%',
    borderRadius: 16,
    padding: 16,
    elevation: 6,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  tabs: {
    marginTop: 12,
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    marginTop: 14,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
  },
  toggleRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  toggleOption: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: {
    fontWeight: '700',
    fontSize: 16,
    color: '#fff',
  },
});
