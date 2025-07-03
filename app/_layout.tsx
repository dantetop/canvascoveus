import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, TouchableOpacity, Dimensions } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import AuthGuard from '@components/AuthGuard';
import { ThemeProvider, useTheme } from '@components/ThemeSettings';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

function TabsLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { colors } = useTheme();
  const screenWidth = Dimensions.get('window').width;
  const [hasUnseen, setHasUnseen] = useState(false);

  const headerIcons = [
    { name: 'cart', route: '/marketplace', size: 24 },
    { name: 'search', route: '/explore', size: 24 },
    { name: 'home', route: '/', size: 24 },
    { name: 'school', route: '/classroom', size: 24 },
    { name: 'add-circle', route: '/create', size: 28, special: true }
  ];

  useEffect(() => {
    let subscription: any;

    const fetchUnseenNotifications = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from('notifications')
        .select('id')
        .eq('user_id', user.id)
        .eq('seen', false);

      setHasUnseen(data?.length > 0);

      subscription = supabase
        .channel('notifications-channel')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          () => fetchUnseenNotifications()
        )
        .subscribe();
    };

    fetchUnseenNotifications();

    return () => {
      if (subscription) supabase.removeChannel(subscription);
    };
  }, []);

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
          height: 80,
          paddingBottom: 20,
          paddingTop: 10,
          paddingHorizontal: 20,
          justifyContent: 'space-around',
        },
        headerStyle: {
          backgroundColor: colors.background,
          borderBottomWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
          height: 100,
        },
        headerTintColor: colors.text,
        headerTitle: '',
        headerLeft: () => (
          <View style={{ 
            flexDirection: 'row', 
            width: screenWidth,
            justifyContent: 'space-around',
            alignItems: 'center',
            paddingHorizontal: 20,
            marginTop: 10
          }}>
            {headerIcons.map((icon, index) => {
              const isActive = pathname === icon.route || 
                (pathname === '/index' && icon.route === '/');
              return (
                <TouchableOpacity 
                  key={index}
                  onPress={() => router.push(icon.route as any)}
                  style={{
                    padding: 8,
                    borderRadius: 20,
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
      <Tabs.Screen name="explore" options={{ title: '', tabBarIcon: ({ color, size }) => (<Ionicons name="earth" size={size} color={color} />) }} />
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
      <Tabs.Screen name="index" options={{ href: null }}/>
      <Tabs.Screen name="classroom" options={{ href: null }}/>
      <Tabs.Screen name="marketplace" options={{ href: null }}/>
      <Tabs.Screen name="create" options={{ href: null }}/>
      <Tabs.Screen name="auth" options={{ href: null }} />
      <Tabs.Screen name="conversation" options={{ href: null }} />
      <Tabs.Screen name="user-profile" options={{ href: null }} />
      <Tabs.Screen name="create-message" options={{ href: null }} />
      <Tabs.Screen name="imageexpandview" options={{ href: null }} />
      <Tabs.Screen name="classroom/[id]" options={{ href: null }} />
    </Tabs>
  );
}

export default function RootLayout() {
  const pathname = usePathname();

  if (pathname === '/auth') {
    return (
      <ThemeProvider>
        <Tabs screenOptions={{ headerShown: false, tabBarStyle: { display: 'none' } }}>
          <Tabs.Screen name="auth" />
          <Tabs.Screen name="index" options={{ href: null }} />
          <Tabs.Screen name="settings" options={{ href: null }} />
          <Tabs.Screen name="explore" options={{ href: null }} />
          <Tabs.Screen name="profile" options={{ href: null }} />
          <Tabs.Screen name="messages" options={{ href: null }} />
          <Tabs.Screen name="notifications" options={{ href: null }} />
          <Tabs.Screen name="classroom" options={{ href: null }} />
          <Tabs.Screen name="marketplace" options={{ href: null }} />
          <Tabs.Screen name="create" options={{ href: null }} />
          <Tabs.Screen name="conversation" options={{ href: null }} />
          <Tabs.Screen name="user-profile" options={{ href: null }} />
        </Tabs>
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
