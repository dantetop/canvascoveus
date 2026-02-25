import * as FileSystem from 'expo-file-system';
import { Buffer } from 'buffer';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';
import ImagePickerComponent from './ImagePicker';
import { useTheme } from '@components/ThemeSettings';
import { Audio } from 'expo-av';
import { useRef } from 'react';

const playUpdateSound = async () => {
  try {
    const { sound } = await Audio.Sound.createAsync(
      require('../assets/sounds/postsuccessful.mp3')
    );
    await sound.playAsync();
  } catch (error) {
    console.warn('Sound error:', error);
  }
};

interface EditModalProps {
  visible: boolean;
  onClose: () => void;
  artworkId: string;
  onUpdated?: (updatedArtwork: any) => void; // ✅ optional
}



const uploadMedia = async (uri: string, isVideo: boolean) => {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error("No session");

    const ext = isVideo ? "mp4" : "jpg";
    const contentType = isVideo ? "video/mp4" : "image/jpeg";
    const fileName = `${Date.now()}.${ext}`;

    const formData = new FormData();
    formData.append("file", {
      uri,
      name: fileName,
      type: contentType,
    } as any);

    const res = await fetch(
      `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/artwork-images/${fileName}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: formData,
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText);
    }

    const { data } = supabase.storage
      .from("artwork-images")
      .getPublicUrl(fileName);

    return data.publicUrl;
  } catch (error) {
    console.error("Upload error:", error);
    return null;
  }
};


export default function EditModal({ visible, onClose, artworkId, onUpdated }: EditModalProps) {
  const { colors } = useTheme();
  const scrollRef = useRef<ScrollView>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (visible && artworkId) {
      // Reset state
      setTitle('');
      setDescription('');
      setSelectedImages([]);
      setSelectedVideos([]);
      setIsUpdating(false);
      scrollRef.current?.scrollTo({ y: 0, animated: false });

      fetchArtwork();
    } else {
      // reset
      setTitle('');
      setDescription('');
      setSelectedImages([]);
      setSelectedVideos([]);
      setIsUpdating(false);
    }
  }, [visible, artworkId]);

  const fetchArtwork = async () => {
    try {
      const { data, error } = await supabase
        .from('artworks')
        .select('*')
        .eq('id', artworkId)
        .single();
      if (error) throw error;

      setTitle(data.title || '');
      setDescription(data.description || '');
      setSelectedImages(data.media_types?.includes('image') ? data.media_urls || [] : []);
      setSelectedVideos(data.media_types?.includes('video') ? data.media_urls || [] : []);
    } catch (error) {
      console.error('Error fetching artwork:', error);
      Alert.alert('Error', 'Failed to load artwork details.');
    }
  };

  const handleUpdate = async () => {
    try {
      setIsUpdating(true);

      const allMedia = [
        ...selectedImages.map((uri) => ({ uri, isVideo: false })),
        ...selectedVideos.map((uri) => ({ uri, isVideo: true })),
      ];

      const uploadedMedia = [];
      for (const media of allMedia) {
        let mediaUrl = media.uri;
        // upload if it's a new file (not URL)
        if (!mediaUrl.startsWith('http')) {
          mediaUrl = await uploadMedia(media.uri, media.isVideo);
        }
        if (mediaUrl) {
          uploadedMedia.push({
            mediaUrl,
            mediaType: media.isVideo ? 'video' : 'image',
          });
        }
      }

      const mediaUrls = uploadedMedia.map((m) => m.mediaUrl);
      const mediaTypes = uploadedMedia.map((m) => m.mediaType);

      const { data: updated, error } = await supabase
        .from('artworks')
        .update({
          title: title.trim(),
          description: description.trim(),
          media_urls: mediaUrls,
          media_types: mediaTypes,
        })
        .eq('id', artworkId)
        .select()
        .single();

      if (error) throw error;

      await playUpdateSound();
      Alert.alert('Success', 'Artwork updated!');
      onUpdated?.(updated);
      onClose();
    } catch (error) {
      console.error('Error updating artwork:', error);
      Alert.alert(
        'Update error',
        error?.message || error?.error_description || 'Something went wrong'
      );
    } finally {
      setIsUpdating(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 20, paddingTop: 60 }}>
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.text }}>Edit Artwork</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView ref={scrollRef} contentContainerStyle={{ flexGrow: 1, padding: 20, gap: 15 }}>
          <TextInput
            style={{ backgroundColor: colors.card, borderRadius: 12, padding: 15, color: colors.text, fontSize: 16 }}
            placeholder="Edit title..."
            placeholderTextColor="#666"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={{ backgroundColor: colors.card, borderRadius: 12, padding: 15, color: colors.text, fontSize: 16, height: 100, textAlignVertical: 'top' }}
            placeholder="Edit description..."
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

          {/* Render previews */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
            {[...selectedImages.map(uri => ({ uri, isVideo: false })), ...selectedVideos.map(uri => ({ uri, isVideo: true }))].map((media, idx) => (
              <View key={idx} style={{ position: 'relative', marginRight: 10 }}>
                <Image
                  source={{ uri: media.uri }}
                  style={{ width: 120, height: 120, borderRadius: 12 }}
                  resizeMode="cover"
                />
                <TouchableOpacity
                  style={{ position: 'absolute', top: 5, right: 5, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 20, padding: 2 }}
                  onPress={() => {
                    if (media.isVideo) setSelectedVideos(v => v.filter(vUri => vUri !== media.uri));
                    else setSelectedImages(i => i.filter(iUri => iUri !== media.uri));
                  }}
                >
                  <Ionicons name="close-circle" size={24} color="#FF6B6B" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity
            style={{ backgroundColor: colors.primary, borderRadius: 25, padding: 15, alignItems: 'center', marginTop: 15, opacity: isUpdating ? 0.6 : 1 }}
            onPress={handleUpdate}
            disabled={isUpdating}
          >
            <Text style={{ fontSize: 18, fontWeight: '600', color: colors.background }}>
              {isUpdating ? 'Updating...' : 'Update'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}
