import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import ProfileImageUpload from './ProfileImageUpload';

export default function AccountSettings() {
  const [profile, setProfile] = useState({
    username: '',
    email: '',
    bio: '',
    privacy: 'public',
    avatar_url: '',
    is_pro: false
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
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (data) {
          setProfile({
            username: data.username || '',
            email: user.email,
            bio: data.bio || '',
            privacy: data.privacy || 'public',
            avatar_url: data.avatar_url || '',
            is_pro: data.is_pro || false
          });
        }
      }
    } catch (error) {
      console.error('Error loading profile', error);
    }
    setLoading(false);
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const updates = {
        id: user.id,
        username: profile.username,
        bio: profile.bio,
        avatar_url: profile.avatar_url,
        is_pro: profile.is_pro
      };

      const { error } = await supabase.from('profiles').upsert(updates);
      if (error) Alert.alert('Error saving profile');
      else Alert.alert('Profile saved');
    } catch (e) {
      console.error('Save error', e);
    }
    setSaving(false);
  };

  const togglePro = () => {
    Alert.alert(
      profile.is_pro ? 'Cancel PRO Subscription' : 'Go PRO',
      profile.is_pro ? 'This will remove your PRO perks.' : 'Unlock perks like fee-free sales, auto boosts, and more.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: profile.is_pro ? 'Downgrade' : 'Upgrade',
          onPress: () => setProfile({ ...profile, is_pro: !profile.is_pro })
        }
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.label}>Username</Text>
      <TextInput
        style={styles.input}
        value={profile.username}
        onChangeText={(text) => setProfile({ ...profile, username: text })}
      />

      <Text style={styles.label}>Bio</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={profile.bio}
        onChangeText={(text) => setProfile({ ...profile, bio: text })}
        multiline
      />

      <Text style={styles.label}>Avatar</Text>
      <ProfileImageUpload
        avatarUrl={profile.avatar_url}
        onUpload={(url) => setProfile({ ...profile, avatar_url: url })}
      />

      <TouchableOpacity style={styles.saveButton} onPress={saveProfile} disabled={saving}>
        <Text style={styles.saveText}>{saving ? 'Saving...' : 'Save Settings'}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.proButton} onPress={togglePro}>
        <Ionicons name="star" size={16} color="#fff" />
        <Text style={styles.proText}>{profile.is_pro ? 'PRO Member ✓' : 'Go PRO'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: '#fff',
  },
  label: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: 'bold',
  },
  input: {
    borderColor: '#ccc',
    borderWidth: 1,
    padding: 10,
    borderRadius: 6,
    marginTop: 6,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  saveButton: {
    marginTop: 20,
    backgroundColor: '#4a90e2',
    padding: 12,
    alignItems: 'center',
    borderRadius: 6,
  },
  saveText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  proButton: {
    marginTop: 20,
    backgroundColor: '#f39c12',
    padding: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
  },
  proText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 6,
  },
});
