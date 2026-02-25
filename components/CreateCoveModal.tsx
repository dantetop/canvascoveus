// CreateCoveModal.tsx

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import * as FileSystem from 'expo-file-system';



interface Props {
  visible: boolean;
  onClose: () => void;
  onCoveCreated: (coveId: string) => void;
}

export default function CreateCoveModal({ visible, onClose, onCoveCreated }: Props) {
  const { colors } = useTheme();
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [category, setCategory] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
    });

    if (!result.canceled) {
      setAvatar(result.assets[0].uri);
    }
  };

  const handleCreateCove = async () => {
  if (!title.trim()) {
    Alert.alert('Missing Fields', 'Cove name is required.');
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

  let avatarUrl: string | null = null;

  // 📸 Upload avatar if selected
  if (avatar) {
  try {
    const ext = avatar.split(".").pop() || "jpg";
    const fileName = `${Date.now()}.${ext}`;
    const filePath = `cove_avatars/${user.id}/${fileName}`;

    const formData = new FormData();

    formData.append("file", {
      uri: avatar,
      name: fileName,
      type: `image/${ext}`,
    } as any);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) throw new Error("No session");

    const uploadRes = await fetch(
      `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/avatars/${filePath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: formData,
      }
    );

    if (!uploadRes.ok) {
      const text = await uploadRes.text();
      throw new Error(text);
    }

    const { data } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    avatarUrl = data.publicUrl;
  } catch (err: any) {
    console.error("UPLOAD ERROR:", err);
    Alert.alert("Upload Error", err.message);
    setLoading(false);
    return;
  }
}



  try {
    // 👉 Insert Cove
    const { data: cove, error } = await supabase
      .from('coves')
      .insert({
        name: title,
        description,
        owner_id: user.id,
        is_private: isPrivate,
        category,
        cover_photo_url: avatarUrl,
      })
      .select()
      .single();

    if (error || !cove) throw error;

    // 👉 Insert membership (creator becomes admin)
    await supabase.from('cove_members').insert([{
      cove_id: cove.id,
      user_id: user.id,
      role: 'admin',
    }]);

    // Reset form
    setTitle('');
    setDescription('');
    setCategory('');
    setIsPrivate(false);
    setAvatar(null);

    onClose();
    onCoveCreated(cove.id);

    // Navigate to the Cove screen
    router.push(`/cove/${cove.id}`);
  } catch (err: any) {
    Alert.alert('Error', err.message || 'Failed to create Cove.');
  } finally {
    setLoading(false);
  }
};

  return (
    <Modal animationType="slide" transparent visible={visible}>
      <View style={styles.overlay}>
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Cove</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
          <Text style={{ color: colors.textSecondary, marginBottom: 12 }}>
            Create your own artwork group
          </Text>

          {/* Cove Avatar */}
          <TouchableOpacity
            style={[styles.avatarBox, { borderColor: colors.border }]}
            onPress={pickImage}
          >
            {avatar ? (
              <Image
                source={{ uri: avatar }}
                style={{ width: 80, height: 80, borderRadius: 40 }}
              />
            ) : (
              <Ionicons name="camera" size={32} color={colors.textSecondary} />
            )}
          </TouchableOpacity>

          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            placeholder="Cove Name (Cannot be changed)"
            placeholderTextColor={colors.textSecondary}
            value={title}
            onChangeText={setTitle}
          />

          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            placeholder="Description (Cannot be changed)"
            placeholderTextColor={colors.textSecondary}
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            placeholder="Category (e.g. Photography, Painting)"
            placeholderTextColor={colors.textSecondary}
            value={category}
            onChangeText={setCategory}
          />

          {/* Privacy Toggle */}
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: colors.text, marginBottom: 8 }}>Privacy</Text>
            <View style={[styles.dropdown, { borderColor: colors.border }]}>
              <TouchableOpacity
                onPress={() => setIsPrivate(false)}
                style={[styles.dropdownOption, !isPrivate && { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: !isPrivate ? colors.background : colors.textSecondary }}>
                  Public
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsPrivate(true)}
                style={[styles.dropdownOption, isPrivate && { backgroundColor: colors.primary }]}
              >
                <Text style={{ color: isPrivate ? colors.background : colors.textSecondary }}>
                  Private
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.primary, marginTop: 16 }]}
            onPress={handleCreateCove}
            disabled={loading}
          >
            <Text style={styles.buttonText}>{loading ? 'Creating...' : 'Create Cove'}</Text>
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
  avatarBox: {
    alignSelf: 'center',
    marginBottom: 16,
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdown: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  dropdownOption: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eee',
  },
  button: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: {
    fontWeight: '600',
    fontSize: 16,
    color: '#fff',
  },
});
