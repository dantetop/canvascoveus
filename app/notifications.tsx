import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';


interface NotificationItem {
  record: string;
  recipient_id: string;
  id: string;
  avatar_url: string;
  message: string;
  seen: boolean;
  created_at: string;
  type?: 'comment' | 'reply' | 'message' | 'like' | 'follow' | 'purchase' | 'follow_request' | 'story';
  artwork_id?: string;
  story_id?: string | null;
  follow_id?: string;
  sender_id?: string;
  username?: string;
  title?: string;
  users?: {
    username: string;
    avatar_url: string;
    record: string;
  };
  artworks?: {
    title: string;
    record: string;
  };
  stories?: {
  title?: string | null;
};
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const router = useRouter();

  useFocusEffect(
  useCallback(() => {
    fetchNotifications(true); // markSeen = true when screen focused
  }, [])
);

useEffect(() => {
  let subscription: any = null;

  const setupSubscription = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    subscription = supabase
      .channel('public:notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${user.id}`,
        },
        async (payload) => {
          const newNotification = payload.record as NotificationItem;

          const { data: enriched, error } = await supabase
            .from('notifications')
            .select(`
  *,
  users:sender_id(avatar_url, username),
  artworks:artwork_id(title),
  stories:story_id(title)
`)
            .eq('id', newNotification.id)
            .single();

          if (!error && enriched) {
            setNotifications((prev) => [enriched, ...prev]);
          } else {
            console.error('Error fetching enriched notification:', error);
          }
        }
      )
      .subscribe();

    // Initial fetch without marking as seen
    fetchNotifications(false);
  };

  setupSubscription();

  return () => {
    if (subscription) supabase.removeChannel(subscription);
  };
}, []);

const fetchNotifications = async (markSeen = false) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { data, error } = await supabase
    .from('notifications')
    .select(`
  *,
  users:sender_id(avatar_url, username),
  artworks:artwork_id(title),
  stories:story_id(title)
`)
    .eq('recipient_id', user.id)
    .order('created_at', { ascending: false });

  if (!error && data) {
    setNotifications(data);
    if (markSeen) {
      markAllAsSeen(data);
    }
  }
};

  const markAllAsSeen = async (notifs: NotificationItem[]) => {
    const unseen = notifs.filter(n => !n.seen);
    if (unseen.length === 0) return;

    const ids = unseen.map(n => n.id);
    await supabase.from('notifications').update({ seen: true }).in('id', ids);
  };

  const handleNotificationPress = (notification: NotificationItem) => {
  // ✅ Don’t stack “messages” on top of notifications (prevents that back-to-notifications loop)
  if (notification.type === 'message') {
    router.replace('/messages' as any);
    return;
  }

  // ✅ Leave profile alone (as requested)
  if (notification.type === 'follow' && notification.sender_id) {
    router.push(`/profile/${notification.sender_id}` as any);
    return;
  }
if (notification.type === 'story' && notification.story_id) {
  router.push({
    pathname: '/story', // change if your route is different
    params: { story_id: notification.story_id, returnTo: '/notifications' },
  } as any);
  return;
}

  // ✅ Go to artwork AND pass a deterministic return target
  if (notification.artwork_id) {
    router.push({
      pathname: '/artwork/[artwork_id]',
      params: { artwork_id: notification.artwork_id, returnTo: '/notifications' },
    } as any);
    return;
  }

  console.log('Notification clicked:', notification.message);
};

  const timeAgo = (dateStr: string) => {
    const now = new Date();
    const created = new Date(dateStr);
    const diff = Math.floor((now.getTime() - created.getTime()) / 1000);

    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return created.toLocaleDateString();
  };



  const renderNotificationMessage = (item: NotificationItem) => {
  const username = item.users?.username || 'Someone';
  switch (item.type) {
    case 'like':
      return `${username} liked your artwork.`;
    case 'comment':
      return `${username} commented on your post.`;
    case 'follow':
      return `${username} started following you.`;
    case 'reply':
      return `${username} replied to your comment.`;
    case 'message':
      return `${username} sent you a message.`;
    case 'purchase':
      return `${username} purchased your artwork.`;
      case 'follow_request':
      return `${username} requested to follow you.`;
      case 'story':
      return `${username} posted a story.`;
    default:
      return `${username} interacted with your post.`;
  }
};

const renderItem = ({ item }: { item: NotificationItem }) => {
  if (item.type === 'follow_request') {
    return (
      <View
        style={[
          styles.card,
          { backgroundColor: item.seen ? 'transparent' : colors.card, borderColor: colors.border }
        ]}
      >
        <Text
          style={[
            styles.text,
            { color: colors.text, fontWeight: item.seen ? 'normal' : 'bold' }
          ]}
        >
          {item.message}
        </Text>
      </View>
    );
  }

  return (
  <TouchableOpacity
    onPress={() => handleNotificationPress(item)}
    style={[
      styles.card,
      styles.row,
      { backgroundColor: item.seen ? 'transparent' : colors.card, borderColor: colors.border }
    ]}
  >
    {/* Avatar */}
    <Image
      source={
        item.users?.avatar_url
          ? { uri: item.users.avatar_url }
          : require('assets/images/avatarplaceholder.png') // optional fallback
      }
      style={styles.avatar}
    />

    {/* Text */}
    <View style={{ flex: 1 }}>
      <Text
        style={[
          styles.text,
          { color: colors.text, fontWeight: item.seen ? 'normal' : 'bold' }
        ]}
      >
        {renderNotificationMessage(item)}
      </Text>

      <Text style={[styles.date, { color: colors.textSecondary }]}>
        {timeAgo(item.created_at)}
      </Text>
    </View>
  </TouchableOpacity>
);

};



  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={notifications}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={{ textAlign: 'center', color: colors.textSecondary, marginTop: 20 }}>
            No notifications yet.
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
  flexDirection: 'row',
  alignItems: 'center',
},

avatar: {
  width: 40,
  height: 40,
  borderRadius: 20,
  marginRight: 12,
},

  container: {
    flex: 1,
    padding: 10,
  },
  card: {
    padding: 12,
    marginVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  text: {
    fontSize: 15,
    fontWeight: '500'
  },
  date: {
    fontSize: 12,
    marginTop: 4
  }
});
