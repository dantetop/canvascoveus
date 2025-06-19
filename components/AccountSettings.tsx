import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import ProfileImageUpload from './ProfileImageUpload';

export default function AccountSettings() {
  const [profile, setProfile] = useState({
    username: '',
    email: '',
    bio: '',
    privacy: 'public',
    avatar_url: ''
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('id', user.id)
          .single();
        
        if (data) {
          setProfile({
            username: data.username || '',
            email: user.email || '',
            bio: data.bio || '',
            privacy: data.privacy || 'public',
            avatar_url: data.avatar_url || ''
          });
        } else {
          // Set default values for new user
          setProfile({
            username: `user_${user.id.slice(0, 8)}`,
            email: user.email || '',
            bio: '',
            privacy: 'public',
            avatar_url: ''
          });
        }
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async () => {
    if (!profile.username.trim()) {
      Alert.alert('Error', 'Username is required');
      return;
    }

    try {
      setSaving(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from('users')
        .upsert({
          id: user.id,
          email: user.email || null,
          username: profile.username.trim() || null,
          bio: profile.bio.trim() || null,
          privacy: profile.privacy,
          avatar_url: profile.avatar_url || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'id'
        });

      if (error) {
        console.error('Profile update error:', error);
        throw error;
      }
      Alert.alert('Success', 'Profile updated successfully');
      // Reload profile to get fresh data
      await loadProfile();
    } catch (error: any) {
      console.error('Profile update error:', error);
      Alert.alert('Error', error.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUploaded = async (url: string) => {
    setProfile(prev => ({...prev, avatar_url: url}));
    // Force a reload to ensure we have the latest data
    setTimeout(() => {
      loadProfile();
    }, 1000);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Account Settings</Text>
      
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Profile Picture</Text>
        <View style={styles.imageContainer}>
          <ProfileImageUpload
            currentImageUrl={profile.avatar_url}
            onImageUploaded={handleImageUploaded}
            size={100}
          />
        </View>
      </View>
      
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Profile Information</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Username *</Text>
          <TextInput
            style={styles.input}
            value={profile.username}
            onChangeText={(text) => setProfile({...profile, username: text})}
            placeholder="Enter username"
            placeholderTextColor="#666"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Bio</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={profile.bio}
            onChangeText={(text) => setProfile({...profile, bio: text})}
            placeholder="Tell us about yourself"
            placeholderTextColor="#666"
            multiline
            numberOfLines={3}
          />
        </View>
      </View>

      <TouchableOpacity 
        style={[styles.saveButton, saving && styles.savingButton]} 
        onPress={updateProfile}
        disabled={saving}
      >
        <Text style={styles.saveText}>
          {saving ? 'Saving...' : 'Save Changes'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', padding: 20 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#fff', marginBottom: 30 },
  loadingText: { color: '#fff', textAlign: 'center', marginTop: 50 },
  section: { marginBottom: 30 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#fff', marginBottom: 15 },
  imageContainer: { alignItems: 'center', marginBottom: 10 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, color: '#999', marginBottom: 8 },
  input: { backgroundColor: '#111', borderRadius: 8, padding: 12, color: '#fff', fontSize: 16 },
  textArea: { height: 80, textAlignVertical: 'top' },
  saveButton: { backgroundColor: '#FF6B6B', borderRadius: 8, padding: 15, alignItems: 'center', marginTop: 20 },
  savingButton: { opacity: 0.7 },
  saveText: { color: '#000', fontSize: 16, fontWeight: '600' }
});