import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, ActivityIndicator, FlatList } from 'react-native';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import { useRouter } from 'expo-router';

export default function JoinedCoves() {
  const { colors } = useTheme();
  const router = useRouter();
  const [joinedCoves, setJoinedCoves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false); // 👈 pull-to-refresh state
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Get current user ID
  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id) setCurrentUserId(user.id);
    };
    getUser();
  }, []);

  // Fetch joined coves
  const fetchJoinedCoves = useCallback(async () => {
    if (!currentUserId) return;

    if (!refreshing) setLoading(true);

    const { data, error } = await supabase
      .from('cove_members')
      .select(`
        role,
        joined_at,
        coves (
          id,
          name,
          description,
          cover_photo_url,
          owner_id,
          users!owner_id(username, avatar_url)
        )
      `)
      .eq('user_id', currentUserId)
      .order('joined_at', { ascending: false });

    if (error) {
      console.error('Error fetching joined coves:', error);
      setJoinedCoves([]);
    } else {
      const flattened = (data || []).map((member: any) => ({
        ...member.coves,
        role: member.role,
        joined_at: member.joined_at,
      }));
      setJoinedCoves(flattened);
    }

    setLoading(false);
    setRefreshing(false); // 👈 stop refresh indicator
  }, [currentUserId, refreshing]);

  useEffect(() => {
    fetchJoinedCoves();
  }, [currentUserId]);

  if (loading && !refreshing) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color="#FF6B6B" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, padding: 12 }}>
      {joinedCoves.length === 0 ? (
        <Text style={{ color: colors.text, textAlign: 'center', marginTop: 20 }}>
          You haven’t joined any coves yet.
        </Text>
      ) : (
        <FlatList
          data={joinedCoves}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={true}
          refreshing={refreshing} // 👈 enable pull-to-refresh
          onRefresh={() => setRefreshing(true)} // 👈 triggers fetch
          renderItem={({ item: cove }) => (
            <TouchableOpacity
              onPress={() => router.push(`/cove/${cove.id}`)}
              style={{
                marginVertical: 6,
                padding: 12,
                borderWidth: 1,
                borderColor: '#ddd',
                borderRadius: 12,
                backgroundColor: colors.card,
              }}
            >
              {cove.cover_photo_url && (
                <Image
                  source={{ uri: cove.cover_photo_url }}
                  style={{ width: '100%', height: 120, borderRadius: 12, marginBottom: 8 }}
                  resizeMode="cover"
                />
              )}
              <Text style={{ fontSize: 16, fontWeight: 'bold', color: colors.text }}>
                {cove.name}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                by {cove.users?.username || 'Unknown'} ({cove.role})
              </Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
