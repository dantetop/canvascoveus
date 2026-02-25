// File: components/ProfileImageUpload.tsx
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from 'lib/supabase';

interface ProfileImageUploadProps {
  avatarUrl?: string;
  onUpload: (url: string) => void;
  size?: number;
}

export default function ProfileImageUpload({
  avatarUrl,
  onUpload,
  size = 120,
}: ProfileImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const pickImage = async () => {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== "granted") {
    Alert.alert("Permission needed", "Camera roll permissions are required");
    return;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });

  if (result.canceled || !result.assets?.[0]) return;

  const uri = result.assets[0].uri;
  setPreviewUri(uri);
  await uploadAvatar(uri);
};


  const uploadAvatar = async (uri: string) => {
  try {
    setUploading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("No user found");

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error("No session");

    const fileExt = uri.split(".").pop() || "jpg";
    const fileName = `${Date.now()}.${fileExt}`;
    const filePath = `${user.id}/${fileName}`;

    const formData = new FormData();
    formData.append("file", {
      uri,
      name: fileName,
      type: "image/jpeg",
    } as any);

    const uploadRes = await fetch(
      `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/avatars/${filePath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: formData,
      }
    );

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      throw new Error(errText);
    }

    const { data: urlData } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    const { error: updateError } = await supabase
      .from("users")
      .update({ avatar_url: publicUrl })
      .eq("id", user.id);

    if (updateError) throw updateError;

    onUpload(publicUrl);
    setPreviewUri(null);
    Alert.alert("Success", "Profile picture updated successfully");
  } catch (error: any) {
    console.error("Upload error:", error);
    Alert.alert("Error", error?.message || "Upload failed");
    setPreviewUri(null);
  } finally {
    setUploading(false);
  }
};



  const displayImage = previewUri || avatarUrl;

  return (
    <TouchableOpacity
      style={[styles.container, { width: size, height: size }]}
      onPress={pickImage}
      disabled={uploading}
    >
      {displayImage ? (
        <Image
          source={{ uri: displayImage }}
          style={[styles.image, { width: size, height: size, borderRadius: size / 2 }]}
        />
      ) : (
        <View style={[styles.placeholder, { width: size, height: size, borderRadius: size / 2 }]}>
          <Ionicons name="person" size={size * 0.4} color="#666" />
        </View>
      )}
      <View style={styles.editButton}>
        <Ionicons name={uploading ? 'hourglass' : 'camera'} size={16} color="white" />
      </View>
      {uploading && (
        <View style={[styles.uploadingOverlay, { width: size, height: size, borderRadius: size / 2 }]}>
          <Text style={styles.uploadingText}>Uploading...</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  image: {
    resizeMode: 'cover',
  },
  placeholder: {
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#FF6B6B',
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#000',
  },
  uploadingOverlay: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadingText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
});
