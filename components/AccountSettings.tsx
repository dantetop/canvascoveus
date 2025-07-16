import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Linking,
} from 'react-native';
import { supabase } from 'lib/supabase';
import ProfileImageUpload from './ProfileImageUpload';
import { useTheme } from '@components/ThemeSettings';
import { useRouter } from 'expo-router';

export default function AccountSettings() {
  const [profile, setProfile] = useState({
    username: '',
    email: '',
    bio: '',
    privacy: 'public',
    avatar_url: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { colors } = useTheme();
  const router = useRouter();

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data, error } = await supabase
          .from('profiles')
          .select('username, bio, privacy, avatar_url')
          .eq('id', user.id)
          .single();

        if (error) console.error('Profile fetch error:', error);

        if (data) {
          setProfile({
            username: data.username || '',
            email: user.email || '',
            bio: data.bio || '',
            privacy: data.privacy || 'public',
            avatar_url: data.avatar_url || '',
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
      if (!user) throw new Error('No user found');

      const { error } = await supabase
        .from('profiles')
        .update({
          username: profile.username.trim() || null,
          bio: profile.bio.trim() || null,
          privacy: profile.privacy === 'public',
          avatar_url: profile.avatar_url || null,
        })
        .eq('id', user.id);

      if (error) {
        console.error('Profile update error:', error);
        Alert.alert('Error', 'Failed to update profile');
      } else {
        Alert.alert('Success', 'Profile updated successfully');
        await loadProfile();
      }
    } catch (error) {
      console.error('Profile update error:', error);
      Alert.alert('Error', error.message || 'Unexpected error occurred');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUploaded = async (url: string) => {
    setProfile(prev => ({ ...prev, avatar_url: url }));
    setTimeout(() => loadProfile(), 1000);
  };

  const handleGoPro = async () => {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      Alert.alert('Error', 'You must be signed in to continue.');
      return;
    }

    try {
      const stripeUrl = 'https://buy.stripe.com/cNifZi7S42BagV04xJ3VC00';
      const supported = await Linking.canOpenURL(stripeUrl);
      if (supported) {
        await Linking.openURL(stripeUrl);
      } else {
        throw new Error('Cannot open Stripe URL');
      }
    } catch (err) {
      console.error('Stripe Checkout error:', err);
      Alert.alert('Error', 'Unable to redirect to checkout');
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text, textAlign: 'center', marginTop: 50 }}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Account Settings</Text>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile Picture</Text>
        <View style={styles.imageContainer}>
          <ProfileImageUpload
            avatarUrl={profile.avatar_url}
            onUpload={handleImageUploaded}
            size={100}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile Information</Text>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.secondaryText }]}>Username *</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.card, color: colors.text }]}
            value={profile.username}
            onChangeText={(text) => setProfile({ ...profile, username: text })}
            placeholder="Enter username"
            placeholderTextColor="#666"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.secondaryText }]}>Bio</Text>
          <TextInput
            style={[styles.input, styles.textArea, { backgroundColor: colors.card, color: colors.text }]}
            value={profile.bio}
            onChangeText={(text) => setProfile({ ...profile, bio: text })}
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
          {saving ? 'Saving...' : 'Saved'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.proButton}
        onPress={handleGoPro}
      >
        <Text style={[styles.proButtonText, { color: colors.text }]}>Go PRO</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 30,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 15,
  },
  imageContainer: {
    alignItems: 'center',
    marginBottom: 10,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    marginBottom: 8,
  },
  input: {
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  saveButton: {
    backgroundColor: '#FF6B6B',
    borderRadius: 8,
    padding: 15,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  savingButton: {
    opacity: 0.7,
  },
  saveText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
  proButton: {
    backgroundColor: 'goldenrod',
    borderRadius: 8,
    padding: 15,
    alignItems: 'center',
    marginBottom: 60,
  },
  proButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
