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
  Switch,
  GestureResponderEvent,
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
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data, error } = await supabase
          .from('users')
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
        .from('users')
        .update({
          username: profile.username.trim() || null,
          bio: profile.bio.trim() || null,
          privacy: profile.privacy,
          avatar_url: profile.avatar_url || null,
        })
        .eq('id', user.id);

        

      if (error) {
        console.error('Profile update error:', error);
        Alert.alert('Error', 'Failed to update profile');
      } else {
        if (oldPassword.trim() && newPassword.trim()) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();


    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: user?.email!,
      password: oldPassword,
    });

    if (signInError) throw new Error('Current password is incorrect.');

    const { error: pwError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (pwError) throw pwError;
  } catch (err) {
    console.error('Password update error:', err);
    Alert.alert('Error', err.message || 'Failed to update password');
  }
}
        Alert.alert('Profile updated successfully');
        await loadProfile();
      }
    } catch (error) {
      console.error('Profile update error:', error);
      Alert.alert('Error', error.message || 'Unexpected error occurred');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      'Confirm Account Deletion',
      'Are you sure you want to permanantly delete your account? This cannot be undone! Please note that any information saved, including bookmarks, categories, messages, comments, and likes, will be deleted. Please email us if you have questions about downloading your account information and history, including posts, images and videos, and other important information you would like to keep before deleting this profile. Email: canvascovecontact@gmail.com',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase.rpc('delete_user');
              if (error) throw error;
              await supabase.auth.signOut();
              router.replace('/auth');
            } catch (error) {
              console.error('Delete account error:', error);
              Alert.alert('Error', 'Failed to delete account');
            }
          },
        },
      ]
    );
  };


  const savePrivacySetting = async (privacy: 'public' | 'private') => {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    console.error('User fetch error:', userError?.message);
    return;
  }

  const is_private = privacy === 'private';

  const { error } = await supabase
    .from('users')
    .update({ privacy, is_private })
    .eq('id', user.id);

  if (error) {
    console.error('Failed to update privacy setting:', error.message);
    throw error;
  }

  console.log('Privacy updated to:', privacy);
};



  const handleImageUploaded = async (url: string) => {
    setProfile(prev => ({ ...prev, avatar_url: url }));
    setTimeout(() => loadProfile(), 1000);
  };

  const handleGoPro = async () => {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

  if (userError || !user || sessionError || !sessionData?.session?.access_token) {
    Alert.alert('Error', 'You must be signed in to continue.');
    return;
  }

  const accessToken = sessionData.session.access_token;

  try {
    const response = await fetch(
      'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/create-checkout',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ user_id: user.id, email: user.email }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      Alert.alert('Checkout Failed', errorText);
      return;
    }

    const { url } = await response.json();
    if (!url) {
      Alert.alert('Error', 'Could not get checkout URL');
      return;
    }

    // Open Stripe Checkout
    Linking.openURL(url);

    // Start polling Supabase to check if user is marked as Pro
    const checkProStatus = async () => {
      const { data, error } = await supabase
        .from('users')
        .select('is_pro')
        .eq('id', user.id)
        .single();

      if (error) {
        console.error('Error checking Pro status:', error);
        return false;
      }

      return data?.is_pro === true;
    };

    const pollInterval = 2000; // every 2 seconds
    const timeout = 120000; // 2 minutes max
    let elapsed = 0;

    const intervalId = setInterval(async () => {
      elapsed += pollInterval;
      const isPro = await checkProStatus();
      if (isPro) {
        clearInterval(intervalId);
        router.push('/prosuccess');
      } else if (elapsed >= timeout) {
        clearInterval(intervalId);
        Alert.alert('Payment Pending', 'Payment not confirmed yet. Please try again.');
      }
    }, pollInterval);

  } catch (err) {
    Alert.alert('Error', 'Something went wrong during checkout.');
    console.error(err);
  }
};



const handleForgotPassword = async () => {
  if (!profile.email) {
    Alert.alert('Error', 'No email address found for this account.');
    return;
  }

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(profile.email, {
      redirectTo: 'canvascove://reset_password', // Replace with your real reset page
    });

    if (error) throw error;

    Alert.alert(
      'Reset Link Sent',
      'Check your email for the password reset link.',
      [{ text: 'OK' }]
    );
  } catch (err) {
    console.error('Forgot password error:', err);
    Alert.alert('Error', err.message || 'Failed to send password reset link.');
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
          <Text style={[styles.label, { color: colors.text }]}>Username *</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.card, color: colors.text }]}
            value={profile.username}
            onChangeText={(text) => setProfile({ ...profile, username: text })}
            placeholder="Enter a username"
            placeholderTextColor="#555"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Bio</Text>
          <TextInput
            style={[styles.input, styles.textArea, { backgroundColor: colors.card, color: colors.text }]}
            value={profile.bio}
            onChangeText={(text) => setProfile({ ...profile, bio: text })}
            placeholder="Tell us a little bit about yourself!"
            placeholderTextColor="#555"
            multiline
            numberOfLines={3}
          />
        </View>

         <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Email Address</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.card, color: colors.text }]}
            value={profile.email}
            editable={false}
          />
        </View>

        <View style={styles.inputGroup}>
  <Text style={[styles.label, { color: colors.text }]}>Current Password</Text>
  <TextInput
    style={[styles.input, { backgroundColor: colors.card, color: colors.text }]}
    value={oldPassword}
    onChangeText={setOldPassword}
    placeholder="Enter current password"
    placeholderTextColor="#555"
    secureTextEntry
  />
</View>

<View style={styles.inputGroup}>
  <Text style={[styles.label, { color: colors.text }]}>New Password</Text>
  <TextInput
    style={[styles.input, { backgroundColor: colors.card, color: colors.text }]}
    value={newPassword}
    onChangeText={setNewPassword}
    placeholder="Enter new password"
    placeholderTextColor="#555"
    secureTextEntry
  />
</View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Profile Type</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
  <Text style={{ color: colors.text, marginRight: 10 }}>Private</Text>
  <Switch
    value={profile.privacy === 'public'} // ON = Public
    onValueChange={async (value) => {
      const newPrivacy = value ? 'public' : 'private';
      setProfile(prev => ({ ...prev, privacy: newPrivacy }));

      try {
        await savePrivacySetting(newPrivacy);
        Alert.alert('Privacy updated', `Your profile is now ${newPrivacy}`);
      } catch (err) {
        console.error('Failed to update privacy:', err);
        Alert.alert('Error', 'Failed to update privacy setting.');
      }
    }}
  />
  <Text style={{ color: colors.text, marginLeft: 10 }}>Public</Text>
</View>

        </View>
      </View>

      <TouchableOpacity
  style={{ marginTop: 10 }}
  onPress={handleForgotPassword}
>
  <Text style={{ color: colors.primary }}>Forgot Password?</Text>
</TouchableOpacity>

      <TouchableOpacity
        style={[styles.saveButton, saving && styles.savingButton]}
        onPress={updateProfile}
        disabled={saving}
      >
        <Text style={styles.saveText}>
          {saving ? 'Saving...' : 'Save Changes'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.proButton}
        onPress={handleGoPro}
      >
        <Text style={[styles.proButtonText, { color: colors.text }]}>Go PRO</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.proButton, { backgroundColor: '#FF4444', marginTop: 20 }]}
        onPress={handleDeleteAccount}
      >
        <Text style={[styles.proButtonText, { color: '#fff' }]}>Delete Account</Text>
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
