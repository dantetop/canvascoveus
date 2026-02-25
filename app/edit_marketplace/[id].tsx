import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ScrollView,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '@components/ThemeSettings';

export default function EditMarketplaceItem() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { colors } = useTheme();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (id) fetchListing();
  }, [id]);

  const fetchListing = async () => {
    const { data, error } = await supabase
      .from('marketplace_items')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      Alert.alert('Error', 'Failed to load item');
      console.error(error);
    } else if (data) {
      setTitle(data.title);
      setDescription(data.description);
      setMediaUrl(data.media_url);
      setPrice(data.price?.toString() || '');
    }
  };

  const handleImagePick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 1,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      setMediaUrl(result.assets[0].uri);
    }
  };

  const handleUpdate = async () => {
    if (!title.trim()) return Alert.alert('Title is required');

    setLoading(true);

    const { error } = await supabase
      .from('marketplace_items')
      .update({ title, description, media_url: mediaUrl, price: parseFloat(price) })
      .eq('id', id);

    setLoading(false);

    if (error) {
      Alert.alert('Error', 'Failed to update listing');
      console.error(error);
    } else {
      router.back();
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.label, { color: colors.text }]}>Title</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        placeholder="Edit Title"
        placeholderTextColor={colors.textSecondary}
      />

      <Text style={[styles.label, { color: colors.text }]}>Description</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        style={[styles.input, styles.textArea, { color: colors.text, borderColor: colors.border }]}
        placeholder="Edit Description"
        placeholderTextColor={colors.textSecondary}
        multiline
      />

      <Text style={[styles.label, { color: colors.text }]}>Price</Text>
      <TextInput
        value={price}
        onChangeText={setPrice}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        placeholder="Edit Price"
        keyboardType="numeric"
        placeholderTextColor={colors.textSecondary}
      />

      <TouchableOpacity style={[styles.button, { backgroundColor: colors.primary }]} onPress={handleImagePick}>
        <Text style={styles.buttonText}>Change Image</Text>
      </TouchableOpacity>

      {mediaUrl ? (
        <Image source={{ uri: mediaUrl }} style={styles.image} />
      ) : null}

      <TouchableOpacity
        style={[styles.button, { backgroundColor: colors.primary, marginTop: 20 }]}
        onPress={handleUpdate}
        disabled={loading}
      >
        <Text style={styles.buttonText}>{loading ? 'Updating...' : 'Update'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    flexGrow: 1,
  },
  label: {
    marginTop: 16,
    fontWeight: 'bold',
    fontSize: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  textArea: {
    height: 100,
  },
  image: {
    width: '100%',
    height: 200,
    marginTop: 16,
    borderRadius: 12,
  },
  button: {
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 15,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
});
