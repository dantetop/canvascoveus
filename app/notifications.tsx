import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';

interface NotificationItem {
  id: string;
  type: 'comment' | 'reply' | 'message';
  content: string;
  seen: boolean;
  created_at: string;
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const router = useRouter();

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setNotifications(data);
      markAllAsSeen(data);
    }
  };

  const markAllAsSeen = async (notifs: NotificationItem[]) => {
    const unseen = notifs.filter(n => !n.seen);
    if (unseen.length === 0) return;

    const ids = unseen.map(n => n.id);
    await supabase.from('notifications').update({ seen: true }).in('id', ids);
  };

  const handleNotificationPress = (notification: NotificationItem) => {
    if (notification.type === 'message') {
      router.push('/messages');
    } else {
      router.push(`/imageexpandview/${notification.id}`);
    }
  };

  const renderItem = ({ item }: { item: NotificationItem }) => (
    <TouchableOpacity onPress={() => handleNotificationPress(item)} style={[styles.card, { backgroundColor: item.seen ? colors.card : '#fdf4f4' }]}>
      <Text style={[styles.text, { color: colors.text }]}>[{item.type}] {item.content}</Text>
      <Text style={[styles.date, { color: colors.textSecondary }]}>{new Date(item.created_at).toLocaleString()}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={notifications}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        ListEmptyComponent={<Text style={{ textAlign: 'center', color: colors.textSecondary }}>No notifications yet.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 10,
  },
  card: {
    padding: 12,
    marginVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc'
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
