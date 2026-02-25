// components/NotificationSettings.tsx
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

// ✅ use your helper
import {
  ensureAndroidNotificationChannels,
  registerForPushNotifications,
} from 'lib/notifications';

type SettingsState = {
  pushNotifications: boolean;
  emailNotifications: boolean;
  likes: boolean;
  comments: boolean;
  stories: boolean;
  follows: boolean;
  messages: boolean;
  marketing: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
};

const DEFAULT_SETTINGS: SettingsState = {
  pushNotifications: true,
  emailNotifications: true,
  likes: true,
  comments: true,
  stories: true,
  follows: true,
  messages: true,
  marketing: false,
  soundEnabled: true,
  vibrationEnabled: true,
};

export default function NotificationSettings() {
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const { colors } = useTheme();

  const applyForegroundHandler = (next: SettingsState) => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: !!next.pushNotifications,
        shouldShowList: !!next.pushNotifications,
        shouldSetBadge: false,
        shouldPlaySound: !!next.soundEnabled,
      }),
    });
  };

  useEffect(() => {
    // ✅ Do NOT auto-register push on mount
    loadNotificationSettings();
  }, []);

  useEffect(() => {
    if (!loading) applyForegroundHandler(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.pushNotifications, settings.soundEnabled, loading]);

  const loadNotificationSettings = async () => {
    try {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) return;

      const { data, error } = await supabase
        .from('users')
        .select('notification_settings')
        .eq('id', user.id)
        .single();

      if (error) {
        console.log('[notif] load error:', error.message);
        setSettings(DEFAULT_SETTINGS);
        return;
      }

      if (data?.notification_settings) {
        const merged = { ...DEFAULT_SETTINGS, ...data.notification_settings };
        setSettings(merged);
        applyForegroundHandler(merged);
      } else {
        await supabase
          .from('users')
          .update({ notification_settings: DEFAULT_SETTINGS })
          .eq('id', user.id);

        setSettings(DEFAULT_SETTINGS);
        applyForegroundHandler(DEFAULT_SETTINGS);
      }
    } catch (error) {
      console.error('Error loading notification settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = async (key: keyof SettingsState, value: boolean) => {
    const prev = settings;
    const next: SettingsState = { ...settings, [key]: value };
    setSettings(next);

    try {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) return;

      // ✅ If enabling push, do the permission/token flow and save expo_push_token
      if (key === 'pushNotifications' && value === true) {
        if (!Device.isDevice) {
          Alert.alert('Push notifications require a physical device');
        } else {
          await ensureAndroidNotificationChannels();
          await registerForPushNotifications(user.id); // saves expo_push_token
        }
      }

      // ✅ If disabling push, clear expo_push_token so backend won’t send
      if (key === 'pushNotifications' && value === false) {
        await supabase.from('users').update({ expo_push_token: null }).eq('id', user.id);
      }

      await supabase
        .from('users')
        .update({ notification_settings: next })
        .eq('id', user.id);
    } catch (error) {
      console.error('Error updating notification settings:', error);
      setSettings(prev); // rollback if write fails
    }
  };

  const notificationOptions = useMemo(
    () =>
      [
        {
          section: 'General',
          items: [
            {
              key: 'pushNotifications',
              title: 'Push Notifications',
              subtitle: 'Receive notifications on this device',
              icon: 'notifications',
            },
            {
              key: 'emailNotifications',
              title: 'Email Notifications',
              subtitle: 'Receive notifications via email',
              icon: 'mail',
            },
          ],
        },
        {
          section: 'Activity',
          items: [
            { key: 'likes', title: 'Likes', subtitle: 'When someone likes your artwork', icon: 'heart' },
            { key: 'comments', title: 'Comments', subtitle: 'When someone comments on your artwork', icon: 'chatbubble' },
            { key: 'follows', title: 'New Followers', subtitle: 'When someone follows you', icon: 'person-add' },
            { key: 'stories', title: 'Stories', subtitle: 'When someone posts a story', icon: 'play-circle' },            
            { key: 'messages', title: 'Messages', subtitle: 'When you receive a new message', icon: 'chatbox' },
          ],
        },
        {
          section: 'Other',
          items: [
            { key: 'marketing', title: 'Marketing', subtitle: 'Updates about new features and tips', icon: 'megaphone' },
            { key: 'soundEnabled', title: 'Sound', subtitle: 'Play sound for notifications', icon: 'volume-high' },
            { key: 'vibrationEnabled', title: 'Vibration', subtitle: 'Vibrate for notifications', icon: 'phone-portrait' },
          ],
        },
      ] as const,
    []
  );

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text }]}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Notification Settings</Text>

      {notificationOptions.map((section, sectionIndex) => (
        <View key={sectionIndex} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.section}</Text>

          {section.items.map((item, itemIndex) => {
            const k = item.key as keyof SettingsState;

            return (
              <View key={itemIndex} style={[styles.settingItem, { backgroundColor: colors.card }]}>
                <View style={styles.settingContent}>
                  <Ionicons name={item.icon as any} size={20} color={colors.primary} style={styles.icon} />
                  <View style={styles.textContainer}>
                    <Text style={[styles.settingTitle, { color: colors.text }]}>{item.title}</Text>
                    <Text style={[styles.settingSubtitle, { color: colors.text }]}>{item.subtitle}</Text>
                  </View>

                  <Switch
                    value={!!settings[k]}
                    onValueChange={(v) => updateSetting(k, v)}
                    trackColor={{ false: colors.border, true: colors.toggle ?? colors.primary }}
                    thumbColor={colors.muted}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 30 },
  section: { marginBottom: 30 },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginBottom: 15 },
  settingItem: { borderRadius: 8, marginBottom: 8, padding: 15 },
  settingContent: { flexDirection: 'row', alignItems: 'center' },
  icon: { marginRight: 15 },
  textContainer: { flex: 1 },
  settingTitle: { fontSize: 16, fontWeight: '500', marginBottom: 2 },
  settingSubtitle: { fontSize: 13 },
});