import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';
import * as FileSystem from 'expo-file-system/legacy';


interface Props {
  selectedImages: string[];
  selectedVideos: string[];
  onImagesSelected: (uris: string[]) => void;
  onVideosSelected: (uris: string[]) => void;
}

export default function ImagePickerComponent({
  selectedImages,
  selectedVideos,
  onImagesSelected,
  onVideosSelected,
}: Props) {
  const { colors } = useTheme();

  const clearSelection = () => {
  onImagesSelected([]);
  onVideosSelected([]);
};

  const pickCameraPhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Camera access is needed.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 1,
    });

    if (!result.canceled && result.assets.length > 0) {
      onImagesSelected([...selectedImages, result.assets[0].uri]);
    }
  };

  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Media library access is needed.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      allowsMultipleSelection: true, // <-- MULTI SELECT
      quality: 1,
    });

    if (!result.canceled && result.assets.length > 0) {
    const remainingSlots = 9 - selectedImages.length; // max 6 images
    if (remainingSlots <= 0) {
      Alert.alert('Limit reached', 'You can only upload up to 9 images.');
      return;
    }

    const uris = result.assets.slice(0, remainingSlots).map(a => a.uri);
    onImagesSelected([...selectedImages, ...uris]);
  }
};

  const pickVideos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Media library access is needed.');
      return;
    }

    const remainingSlots = 2 - selectedVideos.length; // max 2 videos
  if (remainingSlots <= 0) {
    Alert.alert('Limit reached', 'You can only upload up to 2 videos.');
    return;
  }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: false,
      allowsMultipleSelection: true, // <-- MULTI SELECT
      quality: 1,
    });

    if (!result.canceled && result.assets.length > 0) {
      const uris: string[] = [];
      for (const asset of result.assets) {
        const fileInfo = await FileSystem.getInfoAsync(asset.uri);
        const maxSize = 250 * 1024 * 1024;
        if (fileInfo.size && fileInfo.size > maxSize) {
          Alert.alert('Video too large', `Skipped ${asset.uri}`);
          continue;
        }
        uris.push(asset.uri);
      }
      onVideosSelected([...selectedVideos, ...uris]);
    }
  };

  return (
    <View style={styles.container}>
      
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={pickCameraPhoto}
        >
          <Ionicons name="camera" size={20} color={colors.surface} />
          <Text style={styles.buttonText}>Camera</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={pickImages}
        >
          <Ionicons name="image" size={20} color={colors.surface} />
          <Text style={styles.buttonText}>Images</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={pickVideos}
        >
          <Ionicons name="videocam" size={20} color={colors.surface} />
          <Text style={styles.buttonText}>Videos</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
  onPress={clearSelection}
  style={[styles.clearButton, { /* override styles here if needed */ }]}
>
  <Text style={styles.clearButtonText}>Clear Selection</Text>
</TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({

  clearButton: {
    padding: 10,
    backgroundColor: '#FF6B6B',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10, // space from other elements
    width: '100%', // full width by default
  },
  clearButtonText: {
    color: '#020202',
    fontWeight: '600',
    fontSize: 16,
  },
  container: {
    marginTop: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    justifyContent: 'center',
  },
  buttonText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '500',
  },
});
