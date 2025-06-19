import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';

export default function NotificationSettings() {
  const [settings, setSettings] = useState({
    pushNotifications: true,
    emailNotifications: true,
    likes: true,
    comments: true,
    follows: true,
    messages: true,
    marketing: false,
    soundEnabled: true,
    vibrationEnabled: true
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotificationSettings();
  }, []);

  const loadNotificationSettings = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('users')
          .select('notification_settings')
          .eq('id', user.id)
          .single();
        
        if (data?.notification_settings) {
          setSettings({ ...settings, ...data.notification_settings });
        }
      }
    } catch (error) {
      console.error('Error loading notification settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = async (key: string, value: boolean) => {
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      await supabase
        .from('users')
        .upsert({
          id: user.id,
          notification_settings: newSettings,
          updated_at: new Date().toISOString()
        });
    } catch (error) {
      console.error('Error updating notification settings:', error);
    }
  };

  const notificationOptions = [
    {
      section: 'General',
      items: [
        { key: 'pushNotifications', title: 'Push Notifications', subtitle: 'Receive notifications on this device', icon: 'notifications' },
        { key: 'emailNotifications', title: 'Email Notifications', subtitle: 'Receive notifications via email', icon: 'mail' }
      ]
    },
    {
      section: 'Activity',
      items: [
        { key: 'likes', title: 'Likes', subtitle: 'When someone likes your artwork', icon: 'heart' },
        { key: 'comments', title: 'Comments', subtitle: 'When someone comments on your artwork', icon: 'chatbubble' },
        { key: 'follows', title: 'New Followers', subtitle: 'When someone follows you', icon: 'person-add' },
        { key: 'messages', title: 'Messages', subtitle: 'When you receive a new message', icon: 'chatbox' }
      ]
    },
    {
      section: 'Other',
      items: [
        { key: 'marketing', title: 'Marketing', subtitle: 'Updates about new features and tips', icon: 'megaphone' },
        { key: 'soundEnabled', title: 'Sound', subtitle: 'Play sound for notifications', icon: 'volume-high' },
        { key: 'vibrationEnabled', title: 'Vibration', subtitle: 'Vibrate for notifications', icon: 'phone-portrait' }
      ]
    }
  ];

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Notification Settings</Text>
      
      {notificationOptions.map((section, sectionIndex) => (
        <View key={sectionIndex} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.section}</Text>
          
          {section.items.map((item, itemIndex) => (
            <View key={itemIndex} style={styles.settingItem}>
              <View style={styles.settingContent}>
                <Ionicons name={item.icon as any} size={20} color="#FF6B6B" style={styles.icon} />
                <View style={styles.textContainer}>
                  <Text style={styles.settingTitle}>{item.title}</Text>
                  <Text style={styles.settingSubtitle}>{item.subtitle}</Text>
                </View>
                <Switch
                  value={settings[item.key as keyof typeof settings] as boolean}
                  onValueChange={(value) => updateSetting(item.key, value)}
                  trackColor={{ false: '#333', true: '#FF6B6B' }}
                  thumbColor={settings[item.key as keyof typeof settings] ? '#fff' : '#999'}
                />
              </View>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 30,
  },
  loadingText: {
    color: '#fff',
    textAlign: 'center',
    marginTop: 50,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 15,
  },
  settingItem: {
    backgroundColor: '#111',
    borderRadius: 8,
    marginBottom: 8,
    padding: 15,
  },
  settingContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 15,
  },
  textContainer: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#fff',
    marginBottom: 2,
  },
  settingSubtitle: {
    fontSize: 13,
    color: '#666',
  },
});