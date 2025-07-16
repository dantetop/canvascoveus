import React, { useState, Suspense } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import AccountSettings from '@components/AccountSettings';
import NotificationSettings from '@components/NotificationSettings';
import ThemeSettings from '@components/ThemeSettings';
import LanguageSettings from '@components/LanguageSettings';

const Bookmarks = React.lazy(() => import('@components/screens/bookmarks'));

export default function Settings() {
  const router = useRouter();
  const { colors } = useTheme();
  const [activeSection, setActiveSection] = useState<string | null>(null);

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            setActiveSection(null);
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            router.dismissAll();
            router.replace('/auth');
          } catch (error) {
            console.error('Logout error:', error);
            Alert.alert('Error', 'Failed to logout');
          }
        },
      },
    ]);
  };

  const settingsOptions = [
    {
      id: 'account',
      icon: 'person',
      title: 'Account Settings',
      subtitle: 'Personal details, privacy, Password',
    },
    {
      id: 'notifications',
      icon: 'notifications',
      title: 'Notifications',
      subtitle: 'Message, group & call tones',
    },
    {
      id: 'theme',
      icon: 'moon',
      title: 'Dark Mode',
      subtitle: 'Toggle dark/light theme',
    },
    {
      id: 'language',
      icon: 'language',
      title: 'Language',
      subtitle: "English (device's language)",
    },
    {
      id: 'bookmarks',
      icon: 'bookmark',
      title: 'Bookmarks',
      subtitle: 'Saved videos, posts and artworks',
    },
    {
      id: 'help',
      icon: 'help-circle',
      title: 'Help',
      subtitle: 'Help center, FAQ, Contcat Us',
    },
    {
      id: 'about',
      icon: 'information-circle',
      title: 'About',
      subtitle: 'Version, terms of service',
    },
  ];

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'account':
        return <AccountSettings />;
      case 'notifications':
        return <NotificationSettings />;
      case 'theme':
        return <ThemeSettings />;
      case 'language':
        return <LanguageSettings />;
      case 'bookmarks':
        return (
          <Suspense fallback={<Text style={{ color: colors.text }}>Loading...</Text>}>
            <Bookmarks />
          </Suspense>
        );
      case 'about':
        const AboutApp = require('@components/AboutApp').default;
         return <AboutApp />;
      default:
        return null;
    }
  };

  if (activeSection) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => setActiveSection(null)}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        </View>
        {renderActiveSection()}
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Settings</Text>

      {settingsOptions.map((option) => (
        <TouchableOpacity
          key={option.id}
          style={[styles.settingItem, { backgroundColor: colors.surface }]}
          onPress={() => setActiveSection(option.id)}
        >
          <View style={styles.settingContent}>
            <Ionicons name={option.icon as any} size={24} color={colors.primary} style={styles.icon} />
            <View style={styles.textContainer}>
              <Text style={[styles.settingTitle, { color: colors.text }]}>{option.title}</Text>
              <Text style={[styles.settingSubtitle, { color: colors.textSecondary }]}>{option.subtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </View>
        </TouchableOpacity>
      ))}

      <TouchableOpacity
        style={[styles.logoutButton, { backgroundColor: colors.surface, borderColor: '#FF4444' }]}
        onPress={handleLogout}
      >
        <View style={styles.settingContent}>
          <Ionicons name="log-out" size={24} color="#FF4444" style={styles.icon} />
          <View style={styles.textContainer}>
            <Text style={[styles.settingTitle, { color: '#FF4444' }]}>Logout</Text>
            <Text style={[styles.settingSubtitle, { color: colors.textSecondary }]}>Sign out of your account</Text>
          </View>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  backButton: {
    marginRight: 15,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 30,
  },
  settingItem: {
    borderRadius: 12,
    marginBottom: 12,
    padding: 16,
  },
  logoutButton: {
    borderRadius: 12,
    marginTop: 20,
    marginBottom: 60,
    padding: 16,
    borderWidth: 1,
  },
  settingContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 16,
  },
  textContainer: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  settingSubtitle: {
    fontSize: 14,
  },
});
