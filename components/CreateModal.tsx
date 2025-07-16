import * as FileSystem from 'expo-file-system';
import { Buffer } from 'buffer';
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';
import ImagePickerComponent from './ImagePicker';
import { useTheme } from '@components/ThemeSettings';

interface CreateModalProps {
  visible: boolean;
  onClose: () => void;
  type: 'post' | 'story' | 'sell';
}

const uploadImage = async (imageUri: string) => {
  try {
    const fileName = `${Date.now()}.jpg`;
    const fileContent = await FileSystem.readAsStringAsync(imageUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const { data, error } = await supabase.storage
      .from('artwork-images')
      .upload(fileName, Buffer.from(fileContent, 'base64'), {
        contentType: 'image/jpeg',
        upsert: false,
      });

    if (error) throw error;

    const { publicUrl } = supabase.storage
      .from('artwork-images')
      .getPublicUrl(fileName).data;

    return publicUrl;
  } catch (error) {
    console.error('Upload error:', error);
    return null;
  }
};

export default function CreateModal({ visible, onClose, type }: CreateModalProps) {
  const { colors } = useTheme();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [selectedImage, setSelectedImage] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Error', 'Please enter a title');
      return;
    }

    if (type === 'sell' && !price.trim()) {
      Alert.alert('Error', 'Please enter a price');
      return;
    }

    setIsUploading(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();

      if (authError || !user) {
        console.error('Auth error:', authError);
        Alert.alert('Error', 'Please login first');
        return;
      }

      let imageUrl = null;
      if (selectedImage) {
        imageUrl = await uploadImage(selectedImage);
      }

      if (type === 'sell') {
        const { error } = await supabase
          .from('marketplace_items')
          .insert({
            seller_id: user.id,
            title: title.trim(),
            description: description.trim(),
            price: parseFloat(price),
            category: 'art',
            condition: 'new',
            image_url: imageUrl
          });

        if (error) {
          console.error('Marketplace insert error:', error);
          throw error;
        }
        Alert.alert('Success', 'Item listed for sale!');
      } else {
        const { error } = await supabase
          .from('artworks')
          .insert({
            title: title.trim(),
            description: description.trim(),
            user_id: user.id,
            image_url: imageUrl,
            likes_count: 0,
            is_story: type === 'story'
          });

        if (error) {
          console.error('Artwork insert error:', error);
          throw error;
        }
        Alert.alert('Success', type === 'story' ? 'Reel successfully added!' : 'Post Added to feed!');
      }

      resetForm();
      onClose();
    } catch (error) {
      console.error('Error creating content:', error);
      Alert.alert('Upload error', JSON.stringify(error));
    } finally {
      setIsUploading(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPrice('');
    setSelectedImage('');
  };

  const getTitle = () => {
    switch (type) {
      case 'story': return 'Add Reel';
      case 'sell': return 'List Item';
      default: return 'Create Post';
    }
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 20,
      paddingTop: 60,
    },
    title: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
    },
    form: {
      flex: 1,
      padding: 20,
      gap: 15,
    },
    input: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 15,
      color: colors.text,
      fontSize: 16,
    },
    textArea: {
      height: 100,
      textAlignVertical: 'top',
    },
    submitButton: {
      backgroundColor: '#FF6B6B',
      borderRadius: 25,
      padding: 15,
      alignItems: 'center',
      marginTop: 15,
    },
    disabledButton: {
      opacity: 0.6,
    },
    submitText: {
      fontSize: 18,
      fontWeight: '600',
      color: colors.background,
    },
  });

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>{getTitle()}</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Enter title..."
            placeholderTextColor="#666"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Enter description..."
            placeholderTextColor="#666"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
          />
          {type === 'sell' && (
            <TextInput
              style={styles.input}
              placeholder="Enter price ($)..."
              placeholderTextColor="#666"
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
            />
          )}
          <ImagePickerComponent
            onImageSelected={setSelectedImage}
            selectedImage={selectedImage}
          />
          <TouchableOpacity
            style={[styles.submitButton, isUploading && styles.disabledButton]}
            onPress={handleSubmit}
            disabled={isUploading}
          >
            <Text style={styles.submitText}>
              {isUploading
                ? 'Creating...'
                : type === 'sell'
                ? 'List Item'
                : type === 'story'
                ? 'Add Reel'
                : 'Create Post'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
