import { Buffer } from 'buffer';
global.Buffer = global.Buffer || Buffer;
import { Tabs, Slot, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, TouchableOpacity, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import AuthGuard from '@components/AuthGuard';
import { ThemeProvider, useTheme } from '@components/ThemeSettings';
import React, { useEffect, useState } from 'react';
import { supabase } from 'lib/supabase';

function TabsLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { colors } = useTheme();
  const screenWidth = Dimensions.get('window').width;
  const [hasUnseen, setHasUnseen] = useState(false);

  useEffect(() => {
  let mounted = true;
  let subscription: any;

  const fetchUnseenNotifications = async () => {
    try {
      const { error } = await supabase
  .from('profiles')
  .update({
    username: profile.username.trim() || null,
    bio: profile.bio.trim() || null,
    privacy: profile.privacy === 'public',
    avatar_url: profile.avatar_url || null,
    
  })
  .eq('id', user.id);


      if (mounted) setHasUnseen(unseen?.length > 0);

      subscription = supabase
        .channel('notifications-channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          () => fetchUnseenNotifications()
        )
        .subscribe();
    } catch (err) {
      console.warn('Notification fetch error:', err);
    }
  };

  fetchUnseenNotifications();

  return () => {
    mounted = false;
    if (subscription) supabase.removeChannel(subscription);
  };
}, []);


  const headerIcons = [
    { name: 'cart', route: '/marketplace', size: 25 },
    { name: 'earth', route: '/explore', size: 25 },
    { name: 'home', route: '/', size:  25},
    { name: 'school', route: '/classroom', size: 25 },
    { name: 'add-circle', route: '/create', size: 30, special: true }
  ];

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
          height: 70,
          paddingBottom: 0,
          paddingTop: 10,
          paddingHorizontal: 10,
          justifyContent: 'space-around',
        },
        headerStyle: {
          backgroundColor: colors.background,
          borderBottomWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
          height: 60,
        },
        headerTintColor: colors.text,
        headerTitle: '',
        headerLeft: () => (
          <View style={{ 
            flexDirection: 'row', 
            width: screenWidth,
            justifyContent: 'space-around',
            alignItems: 'center',
            paddingHorizontal: 10,
            marginTop: 5
          }}>
            {headerIcons.map((icon, index) => {
              const isActive = pathname === icon.route || 
                (pathname === '/index' && icon.route === '/');
              return (
                <TouchableOpacity 
                  key={index}
                  onPress={() => router.push(icon.route as any)}
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: isActive ? colors.primary : 'transparent'
                  }}
                >
                  <Ionicons 
                    name={icon.name as any} 
                    size={icon.size} 
                    color={icon.special ? colors.primary : (isActive ? colors.background : colors.text)} 
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        ),
      }}
    >
      <Tabs.Screen name="settings" options={{ title: '', tabBarIcon: ({ color, size }) => (<Ionicons name="settings" size={size} color={color} />) }} />
      <Tabs.Screen name="explore" options={{ title: '', tabBarIcon: ({ color, size }) => (<Ionicons name="search" size={size} color={color} />) }} />
      <Tabs.Screen name="profile" options={{ title: '', tabBarIcon: ({ color, size }) => (<Ionicons name="person-circle" size={size + 8} color={color} />) }} />
      <Tabs.Screen name="messages" options={{ title: '', tabBarIcon: ({ color, size }) => (<Ionicons name="chatbubble" size={size} color={color} />) }} />
      <Tabs.Screen
        name="notifications"
        options={{
          title: '',
          tabBarIcon: ({ color, size }) => (
            <View>
              <Ionicons name="notifications" size={size} color={color} />
              {hasUnseen && (
                <View style={{
                  position: 'absolute',
                  top: -2,
                  right: -2,
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: 'red',
                }} />
              )}
            </View>
          ),
        }}
      />
      <Tabs.Screen name="index" options={{ href: null }} />
      <Tabs.Screen name="classroom" options={{ href: null }} />
      <Tabs.Screen name="marketplace" options={{ href: null }} />
      <Tabs.Screen name="create" options={{ href: null }} />
      <Tabs.Screen name="auth" options={{ href: null }} />
      <Tabs.Screen name="conversation" options={{ href: null }} />
      <Tabs.Screen name="user-profile" options={{ href: null }} />
      <Tabs.Screen name="imageexpandview" options={{ href: null }} />
      <Tabs.Screen name="classroom/[id]" options={{ href: null }} />
      <Tabs.Screen name="host/[id]" options={{ href: null }} />
      <Tabs.Screen name="classroom/[id]" options={{ href: null }} />
      <Tabs.Screen name="auth/callback" options={{ href: null }} />

    </Tabs>
  );
}

export default function RootLayout() {
  const pathname = usePathname();

  if (pathname === '/auth') {
    return (
      <ThemeProvider>
        <Slot /> {/* <- This replaces the Tabs-for-auth layout */}
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <AuthGuard>
        <TabsLayout />
      </AuthGuard>
    </ThemeProvider>
  );
}
