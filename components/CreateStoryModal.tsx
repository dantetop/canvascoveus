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
import * as VideoThumbnails from 'expo-video-thumbnails';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const playUploadSound = async () => {
  try {
    const { sound } = await Audio.Sound.createAsync(
      require('../assets/sounds/storyupload.mp3')
    );
    await sound.playAsync();
  } catch (error) {
    console.warn('Sound error:', error);
  }
};

interface CreateStoryModalProps {
  visible: boolean;
  onClose: () => void;
}

type MediaType = 'video' | 'image';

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

    return {
      mediaUrl,
      previewUrl,
      mediaType: (isVideo ? 'video' : 'image') as MediaType,
    };
  } catch (error) {
    console.error('Upload error:', error);
    return {
      mediaUrl: null as string | null,
      previewUrl: null as string | null,
      mediaType: (isVideo ? 'video' : 'image') as MediaType,
    };
  }
};

export default function CreateStoryModal({ visible, onClose }: CreateStoryModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // Android fallback (safe-area bottom is often 0 on some devices)
  const bottomPad = Math.max(insets.bottom, 24);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setSelectedImages([]);
    setSelectedVideos([]);
  };

  const submitLabel = useMemo(() => {
    return isUploading ? 'Creating...' : 'Add Reel';
  }, [isUploading]);

  const handleSubmit = async () => {
    try {
      setIsUploading(true);

      const pickedCount = selectedImages.length + selectedVideos.length;
      if (pickedCount === 0) {
        Alert.alert('Error', 'Please select at least one image or video.');
        return;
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
        mediaType: MediaType;
      }> = [];

      for (const media of allMedia) {
        const up = await uploadMedia(media.uri, media.isVideo);
        if (up.mediaUrl) {
          uploadedMedia.push({
            mediaUrl: up.mediaUrl,
            previewUrl: up.previewUrl,
            mediaType: up.mediaType,
          });
        }
      }

      if (uploadedMedia.length === 0) {
        Alert.alert('Upload error', 'Upload failed. Try again.');
        return;
      }

      const mediaUrls = uploadedMedia.map((m) => m.mediaUrl);
      const previewUrls = uploadedMedia
        .map((m) => m.previewUrl)
        .filter(Boolean) as string[];
      const mediaTypes = uploadedMedia.map((m) => m.mediaType);

      const firstMediaUrl = mediaUrls[0] ?? null;
      const firstPreviewUrl = previewUrls[0] ?? null;
      const firstMediaType = mediaTypes[0] ?? null;

      const { data: newStory, error: insertError } = await supabase
  .from('stories')
  .insert({
    user_id: user.id,
    type: 'story',
    title: title.trim(),
    description: description.trim(),

    is_story: true,

    media_urls: mediaUrls,
    preview_urls: previewUrls,
    media_types: mediaTypes,

    media_url: firstMediaUrl,
    preview_url: firstPreviewUrl ?? '',
    thumbnail_url: firstPreviewUrl ?? null,
    media_type: firstMediaType,

    likes_count: 0,
    comments_count: 0,
  })
  .select('id,user_id')
  .single();

if (insertError) throw insertError;

// 🔔 Notify followers about new story
const { data: followerRows, error: followerErr } = await supabase
  .from('follows')
.select('follower_id')
.eq('followed_id', user.id)
.eq('status', 'accepted');

if (followerErr) {
  console.warn('Failed to load followers for story notify:', followerErr.message);
} else {
  const recipientIds = [
    ...new Set((followerRows ?? []).map((r) => r.follower_id).filter(Boolean)),
  ];

  if (recipientIds.length > 0) {
    void supabase.functions
      .invoke('send_notification', {
        body: {
          type: 'story',
          sender_id: user.id,
          recipient_ids: recipientIds,
          story_id: newStory.id, // story lives in artworks
          event_key: `story:${newStory.id}`,
          title: 'New Story',
          message: 'Posted a new story',
          data: {
            story_id: newStory.id,
            actor_id: user.id,
          },
        },
      })
      .then(({ error }) => {
        if (error) console.warn('Story notify invoke failed:', error.message);
      });
  }
}

      await playUploadSound();
      Alert.alert('Success', 'Reel added!');

      resetForm();
      onClose();
    } catch (error: any) {
      console.error('Error creating story:', error);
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
      paddingBottom: 12, // ✅ do NOT use insets.bottom here
    },
    title: { fontSize: 18, fontWeight: 'bold', color: colors.text },

    form: { flexGrow: 1, padding: 20, gap: 15 },

    input: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 15,
      color: colors.text,
      fontSize: 16,
    },
    textArea: { height: 100, textAlignVertical: 'top' },

    footer: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
      paddingHorizontal: 20,
      paddingTop: 12,
    },

    submitButton: {
      backgroundColor: '#FF6B6B',
      borderRadius: 25,
      padding: 15,
      alignItems: 'center',
    },
    disabledButton: { opacity: 0.6 },
    submitText: { fontSize: 18, fontWeight: '600', color: colors.background },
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

          <Text style={styles.title}>Add Reel</Text>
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
            style={[styles.input, styles.textArea]}
            placeholder="Enter description..."
            placeholderTextColor="#666"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
          />

          <ImagePickerComponent
            selectedImages={selectedImages}
            selectedVideos={selectedVideos}
            onImagesSelected={setSelectedImages}
            onVideosSelected={setSelectedVideos}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
            {[
              ...selectedImages.map((uri) => ({ uri, isVideo: false })),
              ...selectedVideos.map((uri) => ({ uri, isVideo: true })),
            ].map((media, index) => (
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