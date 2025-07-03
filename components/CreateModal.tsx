import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { useTheme } from './ThemeSettings';

export default function CreateModal({ type = 'post' }) {
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [imageUrl, setImageUrl] = useState(null);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images });
    if (!result.canceled) {
      const uri = result.assets[0].uri;
      uploadImage(uri);
    }
  };

  const uploadImage = async (uri) => {
    try {
      setUploading(true);
      import * as FileSystem from 'expo-file-system';

      const fileData = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      const blob = Buffer.from(fileData, 'base64');
      const filename = `${Date.now()}.jpg`;

      const { data, error } = await supabase.storage.from('artwork-images').upload(filename, blob);
      if (error) throw error;

      const { data: publicUrlData } = supabase.storage.from('artwork-images').getPublicUrl(filename);
      setImageUrl(publicUrlData.publicUrl);
    } catch (error) {
      Alert.alert('Upload failed', error?.message || JSON.stringify(error));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    try {
      setUploading(true);
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) throw new Error('User not logged in');

      if (type === 'sell') {
        const { error } = await supabase
          .from('marketplace')
          .insert({
            title: title.trim(),
            description: description.trim(),
            user_id: user.id,
            image_url: imageUrl,
            price: 0,
            is_sold: false
          });
        if (error) throw error;
        Alert.alert('Success', 'Item listed in marketplace!');
      } else if (type === 'story') {
        const { error } = await supabase
          .from('artworks')
          .insert({
            title: title.trim(),
            description: description.trim(),
            user_id: user.id,
            image_url: imageUrl,
            likes_count: 0,
            is_story: true
          });
        if (error) throw error;
        Alert.alert('Success', 'Reel successfully added!');
      } else {
        const { error } = await supabase
          .from('posts')
          .insert({
            user_id: user.id,
            caption: description.trim(),
            image_url: imageUrl
          });
        if (error) throw error;
        Alert.alert('Success', 'Post added to feed!');
      }
    } catch (error) {
      Alert.alert('Error', error?.message || JSON.stringify(error));
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Create {type}</Text>
      <TextInput
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        placeholder="Title"
        placeholderTextColor={colors.textSecondary}
        value={title}
        onChangeText={setTitle}
      />
      <TextInput
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        placeholder="Description"
        placeholderTextColor={colors.textSecondary}
        value={description}
        onChangeText={setDescription}
        multiline
      />
      <TouchableOpacity style={styles.button} onPress={pickImage}>
        <Text style={styles.buttonText}>Pick Image</Text>
      </TouchableOpacity>
      {uploading && <ActivityIndicator size="small" color={colors.primary} />}
      <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={uploading}>
        <Text style={styles.buttonText}>Submit</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20 },
  title: { fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  input: {
    borderWidth: 1,
    borderRadius: 5,
    padding: 10,
    marginBottom: 15,
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 5,
    marginBottom: 10,
  },
  buttonText: {
    color: '#fff',
    textAlign: 'center',
    fontWeight: 'bold',
  },
});
