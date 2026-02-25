import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

interface MarketplaceItem {
  id: string;
  title: string;
  description: string;
  price: number;
  image_url?: string;
  media_url?: string;
  media_type?: string;
  category?: string;
  condition?: string;
  created_at?: string;
}

export default function MarketplaceListings() {
  const { colors } = useTheme();
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetchListings();
  }, []);

  const fetchListings = async () => {
    setLoading(true);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (!user || userError) {
      Alert.alert('Error', 'Unable to fetch user info.');
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('marketplace_items')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Fetch error:', error);
      Alert.alert('Error', 'Could not fetch your listings.');
    } else {
      setItems(data || []);
    }

    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    Alert.alert('Delete Listing', 'Are you sure you want to delete this listing?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('marketplace_items').delete().eq('id', id);
          if (error) {
            Alert.alert('Error', 'Failed to delete listing.');
          } else {
            setItems((prev) => prev.filter((item) => item.id !== id));
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: MarketplaceItem }) => (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {item.media_url && item.media_type?.startsWith('image') && (
        <Image source={{ uri: item.media_url }} style={styles.image} />
      )}
      <View style={styles.info}>
        <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>${item.price}</Text>
        {item.category && (
          <Text style={[styles.detail, { color: colors.text }]}>Category: {item.category}</Text>
        )}
        {item.condition && (
          <Text style={[styles.detail, { color: colors.text }]}>Condition: {item.condition}</Text>
        )}
        <Text style={[styles.description, { color: colors.text }]}>{item.description}</Text>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => router.push(`/edit_marketplace/${item.id}`)}
            style={styles.editButton}
          >
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => handleDelete(item.id)}>
            <Ionicons name="trash" size={22} color="red" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.header, { color: colors.text }]}>Your Marketplace Listings</Text>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.centered}>
          <Text style={{ color: colors.textSecondary }}>You have no active listings.</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  header: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  list: {
    paddingBottom: 40,
  },
  card: {
    borderRadius: 10,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  image: {
    width: 70,
    height: 70,
    borderRadius: 8,
    marginRight: 12,
    backgroundColor: '#ccc',
  },
  info: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 15,
    marginVertical: 2,
  },
  description: {
    fontSize: 14,
    marginTop: 4,
  },
  detail: {
    fontSize: 13,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  editButton: {
    marginRight: 20,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
