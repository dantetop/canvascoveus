// MyCovesScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';

interface Cove {
  id: string;
  name: string;
  description: string | null;
  cover_photo_url: string | null;
}

export default function MyCovesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [coves, setCoves] = useState<Cove[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchCoves();
  }, []);

  const fetchCoves = async () => {
    setLoading(true);

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('coves')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.log('Error fetching coves:', error.message);
    } else {
      setCoves(data || []);
    }

    setLoading(false);
  };

  const renderCove = ({ item }: { item: Cove }) => (
    <TouchableOpacity
      style={[styles.coveCard, { borderColor: colors.border, backgroundColor: colors.card }]}
      onPress={() => router.push(`/cove/${item.id}`)}
    >
      <Text style={[styles.coveName, { color: colors.text }]}>{item.name}</Text>
      {item.description ? (
        <Text style={[styles.coveDesc, { color: colors.textSecondary }]} numberOfLines={2}>
          {item.description}
        </Text>
      ) : null}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : coves.length === 0 ? (
        <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 20 }}>
          You haven’t created any coves yet.
        </Text>
      ) : (
        <FlatList
          data={coves}
          keyExtractor={(item) => item.id}
          renderItem={renderCove}
          contentContainerStyle={{ padding: 16 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  coveCard: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: 12,
  },
  coveName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  coveDesc: {
    fontSize: 14,
  },
});
