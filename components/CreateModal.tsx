import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';
import ImagePickerComponent from './ImagePicker';
import ImagePreview from './ImagePreview';
import { useTheme } from '@components/ThemeSettings';
import { Audio } from 'expo-av';
import { Picker } from '@react-native-picker/picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const playUploadSound = async () => {
  try {
    const { sound } = await Audio.Sound.createAsync(
      require('../assets/sounds/postsuccessful.mp3')
    );
    await sound.playAsync();
  } catch (error) {
    console.warn('Sound error:', error);
  }
};

interface CreateModalProps {
  visible: boolean;
  onClose: () => void;
  type: 'all' | 'story' | 'sell';
}

const uploadMedia = async (uri: string, isVideo: boolean) => {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error('No session');

    const ext = isVideo ? 'mp4' : 'jpg';
    const contentType = isVideo ? 'video/mp4' : 'image/jpeg';
    const fileName = `${Date.now()}.${ext}`;

    // ---- upload main media ----
    const mediaForm = new FormData();
    mediaForm.append(
      'file',
      {
        uri,
        name: fileName,
        type: contentType,
      } as any
    );

    const uploadRes = await fetch(
      `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/artwork-images/${fileName}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: mediaForm,
      }
    );

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      throw new Error(errText);
    }

    const { data: mediaData } = supabase.storage
      .from('artwork-images')
      .getPublicUrl(fileName);

    const mediaUrl = mediaData.publicUrl;

    // ---- video thumbnail ----
    let previewUrl: string | null = null;

    if (isVideo) {
      const { uri: thumbUri } = await VideoThumbnails.getThumbnailAsync(uri, {
        time: 1500,
      });

      const previewName = `${Date.now()}_preview.jpg`;

      const previewForm = new FormData();
      previewForm.append(
        'file',
        {
          uri: thumbUri,
          name: previewName,
          type: 'image/jpeg',
        } as any
      );

      const previewRes = await fetch(
        `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/artwork-images/${previewName}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: previewForm,
        }
      );

      if (!previewRes.ok) {
        const errText = await previewRes.text();
        throw new Error(errText);
      }

      const { data: previewData } = supabase.storage
        .from('artwork-images')
        .getPublicUrl(previewName);

      previewUrl = previewData.publicUrl;
    }

    return { mediaUrl, previewUrl };
  } catch (error) {
    console.error('Upload error:', error);
    return { mediaUrl: null as string | null, previewUrl: null as string | null };
  }
};

export default function CreateModal({ visible, onClose, type }: CreateModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [condition, setCondition] = useState('new');
  const [category, setCategory] = useState('art');

  // Android fallback (safe-area bottom is often 0 on some devices)
  const bottomPad = Math.max(insets.bottom, 24);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPrice('');
    setSelectedImages([]);
    setSelectedVideos([]);
    setCondition('new');
    setCategory('art');
  };

  const headerTitle = useMemo(() => {
    switch (type) {
      case 'story':
        return 'Add Reel';
      case 'sell':
        return 'List Item';
      default:
        return 'Create Post';
    }
  }, [type]);

  const submitLabel = useMemo(() => {
    if (isUploading) return 'Creating...';
    if (type === 'sell') return 'List Item';
    if (type === 'story') return 'Add Reel';
    return 'Create Post';
  }, [isUploading, type]);

  const handleSubmit = async () => {
    try {
      setIsUploading(true);

      const pickedCount = selectedImages.length + selectedVideos.length;

      if ((type === 'story' || type === 'sell') && pickedCount === 0) {
        Alert.alert('Error', 'Please select at least one image or video.');
        return;
      }

      if (type === 'sell') {
        const n = Number(price);
        if (!Number.isFinite(n) || n <= 0) {
          Alert.alert('Error', 'Please enter a valid price.');
          return;
        }
      }

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) throw userError || new Error('User not authenticated');

      const allMedia = [
        ...selectedImages.map((uri) => ({ uri, isVideo: false })),
        ...selectedVideos.map((uri) => ({ uri, isVideo: true })),
      ];

      const uploadedMedia: Array<{
        mediaUrl: string;
        previewUrl: string | null;
        mediaType: 'video' | 'image';
      }> = [];

      for (const media of allMedia) {
        const { mediaUrl, previewUrl } = await uploadMedia(media.uri, media.isVideo);
        if (mediaUrl) {
          uploadedMedia.push({
            mediaUrl,
            previewUrl,
            mediaType: media.isVideo ? 'video' : 'image',
          });
        }
      }

      // If story/sell require media, enforce success
      if ((type === 'story' || type === 'sell') && uploadedMedia.length === 0) {
        Alert.alert('Upload error', 'Upload failed. Try again.');
        return;
      }

      if (type === 'sell') {
        for (const media of uploadedMedia) {
          const { error } = await supabase.from('marketplace_items').insert({
            user_id: user.id,
            title: title.trim(),
            description: description.trim(),
            price: Number(price),
            category,
            condition,
            media_url: media.mediaUrl,
            preview_url: media.previewUrl,
            media_type: media.mediaType,
          });
          if (error) throw error;
        }

        await playUploadSound();
        Alert.alert('Success', 'Items listed for sale!');
      } else {
        const media_urls = uploadedMedia.map((m) => m.mediaUrl);
        const preview_urls = uploadedMedia.map((m) => m.previewUrl).filter(Boolean) as string[];
        const media_types = uploadedMedia.map((m) => m.mediaType);

        const firstMediaUrl = media_urls[0] ?? null;
        const firstPreviewUrl = preview_urls[0] ?? null;
        const firstMediaType = media_types[0] ?? null;

        const { error } = await supabase.from('artworks').insert({
          title: title.trim(),
          description: description.trim(),
          user_id: user.id,

          // arrays
          media_urls,
          preview_urls,
          media_types,

          // single fields (helps playback/list queries if your app uses them)
          media_url: firstMediaUrl,
          preview_url: firstPreviewUrl ?? '',
          thumbnail_url: firstPreviewUrl ?? null,
          media_type: firstMediaType,

          likes_count: 0,
          is_story: type === 'story',
        });

        if (error) throw error;

        await playUploadSound();
        Alert.alert('Success', type === 'story' ? 'Reels added!' : 'Post added!');
      }

      resetForm();
      onClose();
    } catch (error: any) {
      console.error('Error creating content:', error);
      Alert.alert('Upload error', error?.message || JSON.stringify(error));
    } finally {
      setIsUploading(false);
    }
  };

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: insets.top + 12,
      paddingBottom: 12,
    },
    title: { fontSize: 18, fontWeight: 'bold', color: colors.text },

    form: {
      flexGrow: 1,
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

    pickerWrap: {
      backgroundColor: colors.card,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: Platform.OS === 'ios' ? 10 : 0,
    },

    submitButton: {
      backgroundColor: '#FF6B6B',
      borderRadius: 25,
      padding: 15,
      alignItems: 'center',
    },
    disabledButton: { opacity: 0.6 },
    submitText: { fontSize: 18, fontWeight: '600', color: colors.background },

    footer: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
      paddingHorizontal: 20,
      paddingTop: 12,
    },
  });

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} activeOpacity={0.85}>
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>{headerTitle}</Text>
          <View style={{ width: 24 }} />
        </View>

        {/* Form */}
        <ScrollView
          contentContainerStyle={[styles.form, { paddingBottom: 140 + bottomPad }]}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            style={styles.input}
            placeholder="Enter title..."
            placeholderTextColor="#666"
            value={title}
            onChangeText={setTitle}
          />

          <TextInput
            style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
            placeholder="Enter description..."
            placeholderTextColor="#666"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
          />

          {type === 'sell' && (
            <>
              <TextInput
                style={styles.input}
                placeholder="Enter price ($)..."
                placeholderTextColor="#666"
                value={price}
                onChangeText={setPrice}
                keyboardType="numeric"
              />

              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={condition}
                  onValueChange={(value) => setCondition(String(value))}
                  dropdownIconColor={colors.text}
                >
                  <Picker.Item label="New" value="new" />
                  <Picker.Item label="Used" value="used" />
                  <Picker.Item label="New other" value="new other" />
                  <Picker.Item label="Handmade" value="handmade" />
                  <Picker.Item label="Refurbished" value="refurbished" />
                </Picker>
              </View>

              <View style={styles.pickerWrap}>
                <Picker
                  selectedValue={category}
                  onValueChange={(value) => setCategory(String(value))}
                  dropdownIconColor={colors.text}
                >
                  <Picker.Item label="Art" value="art" />
                  <Picker.Item label="Merch" value="merch" />
                  <Picker.Item label="Collectibles" value="collectibles" />
                  <Picker.Item label="Comic Books" value="comic books" />
                  <Picker.Item label="Vintage" value="vintage" />
                  <Picker.Item label="Historical" value="historical" />
                  <Picker.Item label="Painting" value="painting" />
                  <Picker.Item label="Acrylic" value="acrylic" />
                  <Picker.Item label="Pencil" value="pencil" />
                  <Picker.Item label="Handmade Jewelry" value="handmade jewelry" />
                  <Picker.Item label="Jewelry" value="jewelry" />
                  <Picker.Item label="Glassware" value="glassware" />
                  <Picker.Item label="Portraits" value="portraits" />
                  <Picker.Item label="Nature" value="nature" />
                  <Picker.Item label="Handmade" value="handmade" />
                  <Picker.Item label="Electronic" value="electronic" />
                  <Picker.Item label="Clothing" value="clothing" />
                  <Picker.Item label="Timeless" value="timeless" />
                  <Picker.Item label="Other" value="other" />
                </Picker>
              </View>
            </>
          )}

          <ImagePickerComponent
            selectedImages={selectedImages}
            selectedVideos={selectedVideos}
            onImagesSelected={setSelectedImages}
            onVideosSelected={setSelectedVideos}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
            {[...selectedImages.map((uri) => ({ uri, isVideo: false })), ...selectedVideos.map((uri) => ({ uri, isVideo: true }))]
              .map((media, index) => (
                <ImagePreview
                  key={index}
                  imageUri={media.uri}
                  isVideo={media.isVideo}
                  onRemove={() => {
                    if (media.isVideo) setSelectedVideos((v) => v.filter((vUri) => vUri !== media.uri));
                    else setSelectedImages((i) => i.filter((iUri) => iUri !== media.uri));
                  }}
                  style={{ marginRight: 10 }}
                />
              ))}
          </ScrollView>
        </ScrollView>

        {/* Fixed footer submit */}
        <View style={[styles.footer, { paddingBottom: bottomPad + 12 }]}>
          <TouchableOpacity
            style={[styles.submitButton, isUploading && styles.disabledButton]}
            onPress={handleSubmit}
            disabled={isUploading}
            activeOpacity={0.85}
          >
            <Text style={styles.submitText}>{submitLabel}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}