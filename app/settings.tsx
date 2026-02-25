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
import  ThemeSettings, { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import AccountSettings from '@components/AccountSettings';
import NotificationSettings from '@components/NotificationSettings';
import LanguageSettings from '@components/LanguageSettings';





const Bookmarks = React.lazy(() => import('@components/screens/bookmarks'));
const FollowRequests = React.lazy(() => import('@components/screens/followrequests'));
const BoostArtworks = React.lazy(() => import('@components/screens/boostartworks'));
const BlockedUsers = React.lazy(() => import('@components/screens/blockedusers'));
const SupportCreator = React.lazy(() => import('@components/screens/supportcreator'));
const Cove = React.lazy(() => import('@components/screens/mycoves'));
const JoinedCoves = React.lazy(() => import('@components/screens/joinedcoves'));
const Help = React.lazy(() => import('@components/screens/help'));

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
      icon: 'person-outline',
      title: 'Account Settings',
      subtitle: 'Personal details, privacy, Password',
    },
     {
      id: 'safety',
      icon: 'shield-outline',
      title: 'Account Safety',
      subtitle: 'Blocked Users',
    },
    {
      id: 'notifications',
      icon: 'notifications-outline',
      title: 'Notifications',
      subtitle: 'Message, group & call tones',
    },
    {
      id: 'bookmarks',
      icon: 'bookmark-outline',
      title: 'Bookmarks',
      subtitle: 'Saved posts, artworks and marketplace items',
    },
    {
      id: 'followrequests',
      icon: 'person',
      title: 'Follow Requests',
      subtitle: 'People Requesting to Follow You',
    },
    {
      id: 'cove',
      icon: 'person-circle-outline',
      title: 'Coves You Have Created',
      subtitle: 'View and edit your cove',
    },
     {
      id: 'joinedcoves',
      icon: 'people-outline',
      title: 'Coves You Have Joined',
      subtitle: 'View the coves you have joined',
    },
    {
      id: 'coverequests',
      icon: 'people-outline',
      title: 'Cove Member Requests',
      subtitle: 'People requesting to join your Cove',
    },
    {
      id: 'requeststatus',
      icon: 'people-outline',
      title: 'Sent Cove Requests',
      subtitle: 'Coves you requested to join',
    },
    {
      id: 'marketplacelistings',
      icon: 'pricetags-outline',
      title: 'Marketplace Listings',
      subtitle: 'Edit your marketplace items',
    },
    {
      id: 'categories',
      icon: 'grid-outline',
      title: 'Categories',
      subtitle: "Custom Interests",
    },
    {
      id: 'boostartworks',
      icon: 'star-outline',
      title: 'Boost Your Artwork',
      subtitle: "Get a free 24hr boost! ",
    },
    {
      id: 'theme',
      icon: 'moon-outline',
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
      id: 'help',
      icon: 'help-circle-outline',
      title: 'Help',
      subtitle: 'Help center, FAQ, Contcat Us',
    },
    {
      id: 'about',
      icon: 'information-circle-outline',
      title: 'About',
      subtitle: 'Version, terms of service',
    },
    {
      id: 'support',
      icon: 'heart-outline',
      title: 'Support the app creator',
      subtitle: 'Support the creator to help make this app better.',
    },
  ];

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'account':
        return <AccountSettings />;
      case 'safety':
        return <BlockedUsers />;
      case 'notifications':
        return <NotificationSettings />;
      case 'theme':
        return <ThemeSettings />;
        case 'boostartworks':
  return (
    <Suspense fallback={<Text style={{ color: colors.text }}>Loading Boost Artworks...</Text>}>
      <BoostArtworks />
    </Suspense>
  );
        case 'marketplacelistings':
  const MarketplaceListings = require('@components/MarketplaceListings').default;
        return <MarketplaceListings />;  
      case 'categories':
  const CategorySettings = require('@components/Categories').default;
  return <CategorySettings />;
      case 'language':
        return <LanguageSettings />;
      case 'bookmarks':
        return (
          <Suspense fallback={<Text style={{ color: colors.text }}>Loading...</Text>}>
            <Bookmarks />
          </Suspense>
        );
        case 'followrequests':
        return (
          <Suspense fallback={<Text style={{ color: colors.text }}>Loading...</Text>}>
            <FollowRequests />
          </Suspense>
        );
        case 'cove':
        return (
          <Suspense fallback={<Text style={{ color: colors.text }}>Loading...</Text>}>
            <Cove />
          </Suspense>
        );
         case 'joinedcoves':
        return (
          <Suspense fallback={<Text style={{ color: colors.text }}>Loading...</Text>}>
            <JoinedCoves />
          </Suspense>
        );
         case 'coverequests':
  const CoveRequestsScreen = require('@components/screens/joinrequests').default;
  return (
    <CoveRequestsScreen />
  );
   case 'requeststatus':
  const RequestStatusScreen = require('@components/screens/requeststatus').default;
  return (
    <RequestStatusScreen />
  );
   case 'help':
  const HelpScreen = require('@components/screens/help').default;
  return (
    <Help />
  );
      case 'about':
        const AboutApp = require('@components/AboutApp').default;
         return <AboutApp />;
      case 'support':
        return <SupportCreator />;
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
