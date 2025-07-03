import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, Alert, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import ArtCard from '../components/ArtCard';
import { useFocusEffect } from 'expo-router';

const categories = ['All', 'Stories', 'Posts', 'Live'];

export default function ExplorePage() {
  const { colors } = useTheme();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchText, setSearchText] = useState('');
  const [stories, setStories] = useState([]);
  const [posts, setPosts] = useState([]);
  const [liveSessions, setLiveSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchContent();
  }, [selectedCategory]);

  useFocusEffect(
    React.useCallback(() => {
      fetchContent();
    }, [selectedCategory])
  );

  const fetchContent = async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;

      if (selectedCategory === 'All' || selectedCategory === 'Stories') {
        const { data, error } = await supabase
          .from('artworks')
          .select(`*, users!artworks_user_id_fkey(username, avatar_url)`)
          .eq('is_story', true)
          .order('created_at', { ascending: false });
        if (!error) setStories(data || []);
      }

      if (selectedCategory === 'All' || selectedCategory === 'Posts') {
        const { data, error } = await supabase
          .from('posts')
          .select(`*, profiles!posts_user_id_fkey(username, avatar_url)`)
          .order('created_at', { ascending: false });
        if (!error) setPosts(data || []);
      }

      if (selectedCategory === 'All' || selectedCategory === 'Live') {
        const { data, error } = await supabase
          .from('classroom_sessions')
          .select(`*, users!classroom_sessions_instructor_id_fkey(username, avatar_url)`)
          .eq('is_live', true)
          .order('created_at', { ascending: false });
        if (!error) setLiveSessions(data || []);
      }
    } catch (error) {
      console.error('Error fetching content:', error);
      Alert.alert('Error', 'Failed to load content');
    } finally {
      setLoading(false);
    }
  };

  const getFilteredContent = () => {
    let content = [];
    if (selectedCategory === 'All') content = [...stories, ...posts, ...liveSessions];
    else if (selectedCategory === 'Stories') content = stories;
    else if (selectedCategory === 'Posts') content = posts;
    else if (selectedCategory === 'Live') content = liveSessions;

    return content.filter(item =>
      (item.title?.toLowerCase().includes(searchText.toLowerCase()) || '') ||
      (item.caption?.toLowerCase().includes(searchText.toLowerCase()) || '') ||
      (item.description?.toLowerCase().includes(searchText.toLowerCase()) || '')
    );
  };

  const filteredContent = getFilteredContent();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={filteredContent}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ArtCard artwork={item} />}
        contentContainerStyle={{ paddingBottom: 80 }}
        refreshing={loading}
        onRefresh={fetchContent}
        ListHeaderComponent={
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Explore</Text>

            <View style={[styles.searchContainer, { backgroundColor: colors.surface }]}>
              <Ionicons name="search" size={20} color={colors.textSecondary} style={styles.searchIcon} />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder="Search content..."
                placeholderTextColor={colors.textSecondary}
                value={searchText}
                onChangeText={setSearchText}
              />
            </View>

            <View style={styles.categoriesContainer}>
              {categories.map((category) => (
                <TouchableOpacity
                  key={category}
                  style={[
                    styles.categoryButton,
                    { backgroundColor: colors.surface },
                    selectedCategory === category && { backgroundColor: colors.primary },
                  ]}
                  onPress={() => setSelectedCategory(category)}
                >
                  <Text
                    style={[
                      styles.categoryText,
                      { color: colors.textSecondary },
                      selectedCategory === category && { color: colors.background },
                    ]}
                  >
                    {category}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="images-outline" size={64} color={colors.textSecondary} />
              <Text style={[styles.emptyText, { color: colors.text }]}>No content found</Text>
              <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Try a different category or search term</Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 20, paddingHorizontal: 20 },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 15, textAlign: 'center' },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 25,
    paddingHorizontal: 15,
    height: 50,
    marginBottom: 20,
  },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, fontSize: 16 },
  categoriesContainer: {
    flexDirection: 'row',
    marginBottom: 20,
    paddingVertical: 5,
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginRight: 10,
    borderRadius: 20,
  },
  categoryText: { fontWeight: '600' },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: 20,
  },
  emptyText: { fontSize: 18, fontWeight: 'bold', marginTop: 15 },
  emptySubtext: { fontSize: 14, textAlign: 'center', marginTop: 5 },
});
