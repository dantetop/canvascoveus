import { Buffer } from 'buffer';
global.Buffer = global.Buffer || Buffer;
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useEffect, useState, useRef } from 'react';
import { Tabs, Slot, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, TouchableOpacity, Dimensions, Image, Text, StyleSheet, Platform, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';
import { supabase } from 'lib/supabase';
import AuthGuard from '@components/AuthGuard';
import { ThemeProvider, useTheme } from '@components/ThemeSettings';
import * as Application from 'expo-application';
import * as Notifications from "expo-notifications";
import { registerForPushNotifications } from 'lib/notifications';
import { Animated, Easing } from 'react-native';
import CallOverlay, { CallOverlayProvider } from '@components/CallOverlay';
import { handleCallNotificationResponse } from "lib/callnotifications";

const REQUIRED_ANDROID_VERSION_CODE = 1411;

function getAndroidVersionCode(): number | null {
  const raw = Application.nativeBuildVersion; // string | null
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function openPlayStore() {
  const pkg = Application.applicationId;
  if (!pkg) return;

  const marketUrl = `market://details?id=${pkg}`;
  const webUrl = `https://play.google.com/store/apps/details?id=${pkg}`;

  try {
    const can = await Linking.canOpenURL(marketUrl);
    await Linking.openURL(can ? marketUrl : webUrl);
  } catch {
    await Linking.openURL(webUrl);
  }
}

function ForceUpdateScreen({
  currentCode,
  requiredCode,
}: {
  currentCode: number | null;
  requiredCode: number;
}) {
  return (
    <View style={forceUpdateStyles.wrap}>
      <View style={forceUpdateStyles.card}>
        <Text style={forceUpdateStyles.title}>Update Required</Text>

        <Text style={forceUpdateStyles.body}>
          To continue using this app, update on the Play Store. To keep our users and community safe and their data secure, Canvas Cove Needs an update.
        </Text>

        <Text style={forceUpdateStyles.body2}>
          New update includes: SERURITY UPDATES.
        </Text>

        <TouchableOpacity
          style={forceUpdateStyles.btn}
          onPress={openPlayStore}
          activeOpacity={0.85}
        >
          <Text style={forceUpdateStyles.btnText}>Update on Play Store</Text>
        </TouchableOpacity>

      </View>
    </View>
  );
}

const forceUpdateStyles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 18,
    backgroundColor: '#0B1220',
  },
  card: {
    borderRadius: 18,
    padding: 18,
    backgroundColor: '#121B2E',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 10,
  },
  body: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.88)',
    lineHeight: 21,
    marginBottom: 10,
  },
  body2: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.72)',
    lineHeight: 20,
    marginBottom: 16,
  },
  btn: {
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2F80ED',
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
  },
  meta: {
    marginTop: 12,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
  },
});

function TabsLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { colors } = useTheme();
  const screenWidth = Dimensions.get('window').width;
  const insets = useSafeAreaInsets();
  const [authUserId, setAuthUserId] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [readConversations, setReadConversations] = useState<{ [key: string]: boolean }>({});
  const [hasUnseenMessages, setHasUnseenMessages] = useState(false);
  const [hasUnseenNotifications, setHasUnseenNotifications] = useState(false);
  const messageSound = React.useRef<Audio.Sound | null>(null);
  const notificationSound = React.useRef<Audio.Sound | null>(null);
  const [user, setUser] = useState<any>(null);
  const [session, setSession] = useState<any>(null);
  const auraScale = useRef(new Animated.Value(1)).current;
  const auraOpacity = useRef(new Animated.Value(0)).current;
  const didSetupRef = useRef(false);
  const didPushRef = useRef(false);

  useEffect(() => {
  const uid = session?.user?.id;
  if (!uid) return;

  if (didPushRef.current) return;
  didPushRef.current = true;

  registerForPushNotifications(uid);
}, [session?.user?.id]);

 
useEffect(() => {
  // 1️⃣ Get initial session
  const getSession = async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
  };

  getSession();

  // 2️⃣ Listen for login/logout changes
  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    setSession(session);
  });

  return () => {
    listener.subscription.unsubscribe();
  };
}, []);


useEffect(() => {
  let isMounted = true;

  // Foreground notifications
  const subscription = Notifications.addNotificationReceivedListener((notification) => {
    console.log('Notification received:', notification);
  });

  // ✅ Notification tap responses -> always open Notifications screen
  const responseSubscription =
  Notifications.addNotificationResponseReceivedListener((response) => {
    if (handleCallNotificationResponse(response, router)) return;
    router.push("/notifications");
  });

  // ✅ If the app was CLOSED and opened by tapping a notification
  (async () => {
    try {
      const last = await Notifications.getLastNotificationResponseAsync();
      if (!isMounted) return;

      if (last) {
  if (handleCallNotificationResponse(last, router)) return;
  router.push("/notifications");
}
    } catch (e) {
      console.log('getLastNotificationResponseAsync error:', e);
    }
  })();

  return () => {
    isMounted = false;
    subscription.remove();
    responseSubscription.remove();
  };
}, []);

 // Or however you get your current user
 useEffect(() => {
  setUser(session?.user ?? null);
  setAuthUserId(session?.user?.id ?? '');
}, [session?.user?.id]);

useEffect(() => {
    if (didSetupRef.current) return;
    didSetupRef.current = true;

    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event !== 'SIGNED_IN') return;

      const uid = session?.user?.id;
      if (!uid) return;

      const { error } = await supabase
        .from('users')
        .upsert({ id: uid }, { onConflict: 'id' });

      if (error) console.log('users upsert skipped/failed:', error.message);
    });

    return () => sub.subscription.unsubscribe();
  }, []);


// Keep a live ref to the current path so the realtime callback sees the latest route
useEffect(() => {
  const userId = session?.user?.id;
  if (!userId) return;

  const channel = supabase
    .channel(`incoming-calls-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'calls',
        filter: `receiver_id=eq.${userId}`,
      },
      (payload) => {
        const call = payload.new as any;
        if (!call?.id) return;

        console.log('📞 Incoming call:', call.id);
        router.push(`/call/${call.id}`);
      }
    )
    .subscribe((status) => {
      console.log('[CALL] incoming listener status:', status);
    });

  return () => {
    supabase.removeChannel(channel);
  };
}, [session?.user?.id]);

useEffect(() => {
  let mounted = true;

  const loadSounds = async () => {
    const msg = await Audio.Sound.createAsync(
      require('../assets/sounds/incomingchat.mp3')
    );
    const notif = await Audio.Sound.createAsync(
      require('../assets/sounds/notification.mp3')
    );

    if (!mounted) return;
    messageSound.current = msg.sound;
    notificationSound.current = notif.sound;
  };

  loadSounds();

  return () => {
    mounted = false;
    messageSound.current?.unloadAsync();
    notificationSound.current?.unloadAsync();
  };
}, []);

  // Subscribe to avatar updates
useEffect(() => {
  if (!authUserId) return;

  const channel = supabase
    .channel('realtime-avatar')
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'users',
      filter: `id=eq.${authUserId}`,
    }, (payload) => {
      if (payload.new.avatar_url) {
        setAvatarUrl(payload.new.avatar_url); // Update local state immediately
      }
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}, [authUserId]);

  // Fetch current user and avatar, init authUserId
  useEffect(() => {
    let mounted = true;
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !mounted) return;

      setAuthUserId(user.id);

      // Fetch avatar
      const { data, error } = await supabase
        .from('users')
        .select('avatar_url')
        .eq('id', user.id)
        .single();

      if (!error) {
        setAvatarUrl(data?.avatar_url ?? null);
      }

      // Fetch conversations IDs for user
      const { data: conversations, error: convError } = await supabase
        .from('conversations')
        .select('id')
        .or(`participant1_id.eq.${user.id},participant2_id.eq.${user.id}`);

      if (convError) {
        console.error('Error fetching conversations:', convError);
        return;
      }

      // Load readConversations from AsyncStorage
      const storedReads = await AsyncStorage.getItem('readConversations');
      const storedReadConversations = storedReads ? JSON.parse(storedReads) : {};

      setReadConversations(storedReadConversations);

      // Determine if any conversation is unread
      const unreadExists = conversations?.some(
  conv => storedReadConversations[conv.id] !== true
) ?? false;

      setHasUnseenMessages(unreadExists);
    }
    init();

    return () => {
      mounted = false;
    };
  }, []);

  // When readConversations or authUserId change, re-check for unread messages
  useEffect(() => {
    async function checkUnread() {
      if (!authUserId) return;

      const { data: conversations } = await supabase
        .from('conversations')
        .select('id')
        .or(`participant1_id.eq.${authUserId},participant2_id.eq.${authUserId}`);

      if (!conversations) return;

      const unreadExists = conversations.some(conv => !readConversations[conv.id]);
      setHasUnseenMessages(unreadExists);
    }
    checkUnread();
  }, [readConversations, authUserId]);

  // Subscribe to new messages, mark conversation unread on insert
useEffect(() => {
  if (!authUserId) return;

  let channel: any;

  const subscribe = () => {
    return supabase
      .channel('realtime-messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages'
          
        },
        async (payload) => {
          const message = payload.new;
          if (message.recipient_id !== authUserId) return;

          
          // 🔔 play sound ONLY if not on messages screen
          if (!pathname.startsWith('/conversation')) {
            messageSound.current?.replayAsync();
            setHasUnseenMessages(true);
          }


          setReadConversations(prev => {
            const updated = { ...prev, [message.conversation_id]: false };
            AsyncStorage.setItem('readConversations', JSON.stringify(updated));
            return updated;
          });
        }
      )
      .subscribe();
  };

  channel = subscribe();

  // 🧠 watchdog — keeps prod from silently dying
  const interval = setInterval(() => {
    if (!channel || channel.state !== 'joined') {
      console.log('Messages realtime disconnected — reconnecting');
      if (channel) supabase.removeChannel(channel);
      channel = subscribe();
    }
  }, 5000);

  return () => {
    clearInterval(interval);
    if (channel) supabase.removeChannel(channel);
  };
}, [authUserId, pathname]);

  // Subscribe and check unseen notifications
  useEffect(() => {
  let mounted = true;
  let subscription: any;

  const playNotificationSound = async () => {
    try {
      notificationSound.current && await notificationSound.current.replayAsync();
    } catch (err) {
      console.warn("Failed to play notification sound:", err);
    }
  };

  async function fetchUnseenNotifications() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', user.id)
      .eq('seen', false);

    if (error) {
      console.warn('Notification fetch error:', error.message);
      return;
    }

    if (mounted) {
      setHasUnseenNotifications(data.length > 0);
    }
  }

  fetchUnseenNotifications();

  const subscribe = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const ch = supabase
      .channel('notifications-channel')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${user.id}`,
      }, async () => {
        fetchUnseenNotifications();
        playNotificationSound(); // 🔔 play sound on new notification
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${user.id}`,
      }, async (payload) => {
        if (payload.new.unseen) {
          fetchUnseenNotifications();
        }
      })
      .subscribe();

    return ch;
  };

  (async () => {
    subscription = await subscribe();
  })();

  // 🧠 Watchdog: reconnect if the subscription dies
  const interval = setInterval(async () => {
    if (!subscription || subscription.state !== 'joined') {
      console.log("Notifications channel disconnected — reconnecting");
      if (subscription) supabase.removeChannel(subscription);
      subscription = await subscribe();
    }
  }, 1000);

  return () => {
    mounted = false;
    clearInterval(interval);
    if (subscription) {
      subscription.unsubscribe();
      supabase.removeChannel(subscription);
    }
  };
}, []);

  // Header icons for top bar
  const headerIcons = [
    { name: 'cart-outline', route: '/marketplace', size: 25 },
    { name: 'earth-outline', route: '/explore', size: 25 },
    { name: 'home-outline', route: '/', size: 25 },
    { name: 'school-outline', route: '/classroom', size: 25 },
    { name: 'create-outline', route: '/create', size: 25, special: false },
  ];

  // Message tab icon with red dot and marking read on press
  const messageTabIcon = ({ color, size }: { color: string; size: number }) => (
    <TouchableOpacity
      onPress={async () => {
        // Mark all conversations read
        setHasUnseenMessages(false);
        const storedReads = await AsyncStorage.getItem('readConversations');
        const localReads = storedReads ? JSON.parse(storedReads) : {};

        const updatedReads = Object.fromEntries(
          Object.keys(localReads).map(key => [key, true])
        );

        await AsyncStorage.setItem('readConversations', JSON.stringify(updatedReads));
        setReadConversations(updatedReads);

        router.push('/messages');
      }}
      activeOpacity={0.7}
    >
      <View>
        <Ionicons name="chatbubble-outline" size={size} color={color} />
        {hasUnseenMessages && (
          <View
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: 'red',
            }}
          />
        )}
      </View>
    </TouchableOpacity>
  );

  // Notifications tab icon with red dot
  const notificationTabIcon = ({ color, size }: { color: string; size: number }) => (
    <TouchableOpacity
      onPress={() => {
        setTimeout(() => setHasUnseenNotifications(false), 500);
        router.push('/notifications');
      }}
      activeOpacity={0.7}
    >
      <View>
        <Ionicons name="notifications-outline" size={size} color={color} />
        {hasUnseenNotifications && (
          <View
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: 'red',
            }}
          />
        )}
      </View>
    </TouchableOpacity>
  );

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
  height: 60 + insets.bottom,
  paddingBottom: insets.bottom,
  paddingTop: 10,
  paddingHorizontal: 10,
  justifyContent: 'space-around',
},
        headerStyle: {
  backgroundColor: colors.background,
  borderBottomWidth: 0,
  elevation: 0,
  shadowOpacity: 0,
  height: 60 + insets.top,
},
        headerTintColor: colors.text,
        headerTitle: '',
        headerLeft: () => (
          <View
  style={{
    flexDirection: 'row',
    width: screenWidth,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 5,
  }}
>
            {headerIcons.map((icon, index) => {
              const isActive = pathname === icon.route || (pathname === '/index' && icon.route === '/');
              return (
                <TouchableOpacity
                  key={index}
                  onPress={() => router.push(icon.route as any)}
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: isActive ? colors.primary : 'transparent',
                  }}
                >
                  <Ionicons
                    name={icon.name as any}
                    size={icon.size}
                    color={icon.special ? colors.primary : isActive ? colors.background : colors.text}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ href: null }} />
      <Tabs.Screen
        name="settings"
        options={{
          title: '',
          tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: '',
          tabBarIcon: ({ color, size }) => <Ionicons name="search-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
  name="profile"
  options={{
    title: '',
    tabBarIcon: ({ size }) => (
      <View style={{ justifyContent: 'center', alignItems: 'center' }}>
        <Animated.View
          style={{
            position: 'absolute',
            width: size + 20,
            height: size + 20,
            borderRadius: 999,
            backgroundColor: '#3e59b3',
            opacity: auraOpacity,
            transform: [{ scale: auraScale }],
            shadowColor: '#3e59b3',
            shadowOpacity: 0.9,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: 0 },
            elevation: 20,
          }}
        />

        {avatarUrl ? (
          <Image
            source={{ uri: avatarUrl }}
            style={{
              width: size + 12,
              height: size + 12,
              borderRadius: 999,
            }}
          />
        ) : (
          <Ionicons
            name="person-circle"
            size={size + 8}
            color={colors.text}
          />
        )}
      </View>
    ),
  }}
  listeners={{
  tabLongPress: () => {
  // Animate IN
  Animated.parallel([
    Animated.timing(auraOpacity, {
      toValue: 3,
      duration: 500,
      useNativeDriver: true,
    }),
    Animated.timing(auraScale, {
      toValue: 1,
      duration: 500,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }),
  ]).start(() => {
    // Animate OUT smoothly
    Animated.parallel([
      Animated.timing(auraOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(auraScale, {
        toValue: 3,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start(() => {
      router.push('/ai-launch');
    });
  });
},
}}

/>
      <Tabs.Screen
        name="messages"
        options={{
          title: '',
          tabBarIcon: messageTabIcon,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: '',
          tabBarIcon: notificationTabIcon,
        }}
      />
      {/* Repeat these with your routes and options as needed */}
      <Tabs.Screen name="classroom" options={{ href: null }} />
      <Tabs.Screen name="marketplace" options={{ href: null }} />
      <Tabs.Screen name="create" options={{ href: null }} />
      <Tabs.Screen name="auth" options={{ href: null }} />
      <Tabs.Screen name="conversation" options={{ href: null }} />
      <Tabs.Screen name="user-profile" options={{ href: null }} />
      <Tabs.Screen name="classroom/[room_name]" options={{ href: null }} />
      <Tabs.Screen name="host/[id]" options={{ href: null }} />
      <Tabs.Screen name="auth/callback" options={{ href: null }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
      <Tabs.Screen name="edit_artwork/[id]" options={{ href: null }} />
      <Tabs.Screen name="edit_marketplace/[id]" options={{ href: null }} />
      <Tabs.Screen name="prosuccess" options={{ href: null }} />
      <Tabs.Screen name="profile/[id]" options={{ href: null }} />
      <Tabs.Screen name="conversation/[id]" options={{ href: null }} />
      <Tabs.Screen name="usermarketprofile/[userId]" options={{ href: null }} />
      <Tabs.Screen name="profile/[userId]" options={{ href: null }} />
      <Tabs.Screen name="reset_password" options={{ href: null }} />
      <Tabs.Screen name="artwork/[artwork_id]" options={{ href: null }} />
      <Tabs.Screen name="classpaysuccess" options={{ href: null }} />
      <Tabs.Screen name="cove/[id]" options={{ href: null }} />
      <Tabs.Screen name="joinrequests/joinrequests" options={{ href: null }} />
      <Tabs.Screen name="followinfo/[id]" options={{ href: null }} />
      <Tabs.Screen name="calls/outgoing" options={{ href: null }} />
      <Tabs.Screen name="call/[call_id]" options={{ href: null }} />
      <Tabs.Screen name="user/[id]" options={{ href: null }} />
      <Tabs.Screen name="auth-callback" options={{ href: null }} />
      <Tabs.Screen name="ai-assistant" options={{ href: null }} />
      <Tabs.Screen name="ai-launch" options={{ href: null }} />
      <Tabs.Screen name="reels" options={{ href: null }} />
      <Tabs.Screen name="story" options={{ href: null }} />
    </Tabs>
  );
}

export default function RootLayout() {
  const pathname = usePathname();

  const androidCode = Platform.OS === 'android' ? getAndroidVersionCode() : null;
  const needsUpdate =
    Platform.OS === 'android' &&
    androidCode !== null &&
    androidCode < REQUIRED_ANDROID_VERSION_CODE;

  if (needsUpdate) {
    return (
      <ForceUpdateScreen
        currentCode={androidCode}
        requiredCode={REQUIRED_ANDROID_VERSION_CODE}
      />
    );
  }

if (
    pathname === '/auth' ||
    pathname === '/auth-callback' ||
    pathname === '/reset_password'
  ) {    return (
      <ThemeProvider>
        <Slot />
      </ThemeProvider>
    );
  }

  return (
  <SafeAreaProvider>
    <CallOverlayProvider>
      <ThemeProvider>
        <AuthGuard>
          <TabsLayout />
        </AuthGuard>

        <CallOverlay />
      </ThemeProvider>
    </CallOverlayProvider>
  </SafeAreaProvider>
);
}