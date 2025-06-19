import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/app/lib/supabase';
import { useTheme } from '@/components/ThemeSettings';
import ArtCard from '../components/ArtCard';

const categories = ['All', 'Stories', 'Posts', 'Live'];

export default function ExplorePage() {
  const { colors } = useTheme();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchText, setSearchText] = useState('');
  const [artworks, setArtworks] = useState([]);
  const [stories, setStories] = useState([]);
  const [liveSessions, setLiveSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchContent();
  }, [selectedCategory]);

  const fetchContent = async () => {
    try {
      setLoading(true);
      
      // Get current user session
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        console.log('No session found');
        setLoading(false);
        return;
      }
      
      if (selectedCategory === 'All' || selectedCategory === 'Stories') {
        const { data: storyData, error: storyError } = await supabase
          .from('artworks')
          .select(`
            *,
            users!artworks_user_id_fkey(username, avatar_url)
          `)
          .eq('is_story', true)
          .order('created_at', { ascending: false });
        
        if (storyError) {
          console.error('Error loading stories:', storyError);
        } else {
          setStories(storyData || []);
        }
      }
      
      if (selectedCategory === 'All' || selectedCategory === 'Posts') {
        const { data: artworkData, error: artworkError } = await supabase
          .from('artworks')
          .select(`
            *,
            users!artworks_user_id_fkey(username, avatar_url)
          `)
          .eq('is_story', false)
          .order('created_at', { ascending: false });
        
        if (artworkError) {
          console.error('Error loading artworks:', artworkError);
          Alert.alert('Error', 'Error loading artworks: ' + JSON.stringify(artworkError));
        } else {
          setArtworks(artworkData || []);
        }
      }
      
      if (selectedCategory === 'All' || selectedCategory === 'Live') {
        const { data: liveData, error: liveError } = await supabase
          .from('classroom_sessions')
          .select(`
            *,
            users!classroom_sessions_instructor_id_fkey(username, avatar_url)
          `)
          .eq('is_live', true)
          .order('created_at', { ascending: false });
        
        if (liveError) {
          console.error('Error loading live sessions:', liveError);
        } else {
          setLiveSessions(liveData || []);
        }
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
    
    if (selectedCategory === 'All') {
      content = [...stories, ...artworks, ...liveSessions];
    } else if (selectedCategory === 'Stories') {
      content = stories;
    } else if (selectedCategory === 'Posts') {
      content = artworks;
    } else if (selectedCategory === 'Live') {
      content = liveSessions;
    }
    
    return content.filter(item => 
      (item.title?.toLowerCase().includes(searchText.toLowerCase()) || '') ||
      (item.description?.toLowerCase().includes(searchText.toLowerCase()) || '')
    );
  };

  const filteredContent = getFilteredContent();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesContainer}>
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
      </ScrollView>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading content...</Text>
          </View>
        ) : (
          <>
            {filteredContent.map((item) => (
              <ArtCard key={item.id} artwork={item} />
            ))}
            
            {filteredContent.length === 0 && !loading && (
              <View style={styles.emptyContainer}>
                <Ionicons name="images-outline" size={64} color={colors.textSecondary} />
                <Text style={[styles.emptyText, { color: colors.text }]}>No content found</Text>
                <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Try a different category or search term</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 25,
    paddingHorizontal: 15,
    height: 50,
    marginBottom: 20,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  categoriesContainer: {
    marginBottom: 20,
  },
  categoryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginRight: 10,
    borderRadius: 20,
  },
  categoryText: {
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
  },
  loadingText: {
    fontSize: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 50,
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
});