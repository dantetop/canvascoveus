// app/settings/BlockedUsers.tsx

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';

export default function BlockedUsers() {
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { colors } = useTheme();

  useEffect(() => {
    fetchBlockedUsers();
  }, []);

  const fetchBlockedUsers = async () => {
    setLoading(true);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error('User not authenticated:', userError?.message);
      setLoading(false);
      return;
    }

    // Step 1: get blocked IDs and blocked_users row IDs
    const { data: blocks, error: blocksError } = await supabase
      .from('blocked_users')
      .select('id, blocked_id')
      .eq('blocker_id', user.id);

    if (blocksError) {
      console.error('Error fetching blocked users:', blocksError.message);
      setBlockedUsers([]);
      setLoading(false);
      return;
    }

    if (!blocks || blocks.length === 0) {
      setBlockedUsers([]);
      setLoading(false);
      return;
    }

    // Step 2: get user info for those blocked IDs
    const blockedIds = blocks.map(b => b.blocked_id);

    const { data: usersData, error: usersError } = await supabase
      .from('users')
      .select('id, username, avatar_url')
      .in('id', blockedIds);

    if (usersError) {
      console.error('Error fetching user info:', usersError.message);
      setBlockedUsers([]);
    } else {
      // merge blocked_users.id into user info
      const blockedUsersWithInfo = usersData.map(user => {
        const blockedRow = blocks.find(b => b.blocked_id === user.id);
        return {
          blocked_row_id: blockedRow?.id, // <- correct ID for delete
          id: user.id,
          username: user.username,
          avatar_url: user.avatar_url,
        };
      });
      setBlockedUsers(blockedUsersWithInfo);
    }

    setLoading(false);
  };

  const unblockUser = async (blockedRowId: string) => {
    const { error } = await supabase
      .from('blocked_users')
      .delete()
      .eq('id', blockedRowId);

    if (error) {
      console.error('Error unblocking user:', error.message);
    } else {
      setBlockedUsers(prev => prev.filter(u => u.blocked_row_id !== blockedRowId));
    }
  };

  const renderBlockedUser = ({ item }: { item: any }) => (
    <View style={styles.userRow}>
      <View style={styles.userInfo}>
        {item.avatar_url ? (
          <Image source={{ uri: item.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: '#ccc' }]} />
        )}
        <Text style={[styles.userText, { color: colors.text }]}>
          {item.username || 'Unknown User'}
        </Text>
      </View>
      <TouchableOpacity
        onPress={() => {
          Alert.alert(
            "Unblock User",
            `Are you sure you want to unblock ${item.username}?`,
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Yes",
                onPress: () => unblockUser(item.blocked_row_id),
              },
            ]
          );
        }}
      >
        <Text style={{ color: colors.primary, fontWeight: "bold" }}>
          Unblock
        </Text>
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!blockedUsers.length) {
    return (
      <View style={styles.loader}>
        <Text style={styles.emptyText}>You haven’t blocked anyone yet.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={blockedUsers}
      keyExtractor={(item) => item.blocked_row_id}
      renderItem={renderBlockedUser}
      contentContainerStyle={styles.listContainer}
    />
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    color: '#999',
    fontSize: 16,
  },
  listContainer: {
    padding: 16,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  userText: {
    fontSize: 16,
  },
});
