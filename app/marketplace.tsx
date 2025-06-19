import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import { useTheme } from '@/components/ThemeSettings';

interface MarketplaceItem {
  id: string;
  title: string;
  description: string;
  price: number;
  image_url: string;
  seller_id: string;
  category: string;
  condition: string;
  created_at: string;
  users?: {
    username: string;
  };
}

export default function Marketplace() {
  const { colors } = useTheme();
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchItems();
  }, []);

  const fetchItems = async () => {
    try {
      const { data, error } = await supabase
        .from('marketplace_items')
        .select(`
          *,
          users!marketplace_items_seller_id_fkey(username)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error fetching items:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleItemPress = (item: MarketplaceItem) => {
    Alert.alert(
      item.title,
      `Price: $${item.price}\nSeller: ${item.users?.username || 'Unknown'}\n\n${item.description}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Contact Seller', onPress: () => Alert.alert('Success', 'Message sent to seller!') }
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading marketplace...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView style={styles.content}>
        <View style={styles.header}>
          <Ionicons name="storefront" size={32} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text }]}>Marketplace</Text>
        </View>
        
        {items.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="bag-outline" size={64} color={colors.textSecondary} />
            <Text style={[styles.emptyText, { color: colors.text }]}>No items for sale</Text>
            <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>List an item from the create tab!</Text>
          </View>
        ) : (
          <View style={styles.itemGrid}>
            {items.map((item) => (
              <TouchableOpacity 
                key={item.id} 
                style={[styles.item, { backgroundColor: colors.surface }]}
                onPress={() => handleItemPress(item)}
              >
                <Image 
                  source={{ uri: item.image_url || 'https://picsum.photos/200/150?item=' + item.id }} 
                  style={styles.itemImage} 
                />
                <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={[styles.itemPrice, { color: colors.primary }]}>
                  ${item.price.toFixed(2)}
                </Text>
                <Text style={[styles.sellerName, { color: colors.textSecondary }]}>
                  by {item.users?.username || 'Unknown'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginLeft: 15,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 100,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 15,
  },
  emptySubtext: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 5,
  },
  itemGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  item: {
    width: '48%',
    borderRadius: 12,
    padding: 12,
    marginBottom: 15,
  },
  itemImage: {
    height: 120,
    borderRadius: 8,
    marginBottom: 10,
    resizeMode: 'cover',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 5,
    minHeight: 35,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 3,
  },
  sellerName: {
    fontSize: 12,
  },
});