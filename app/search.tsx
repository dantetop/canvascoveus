import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  Image,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import ArtCard from '@components/ArtCard';
import AsyncStorage from '@react-native-async-storage/async-storage';

type UserItem = {
  id: string;
  username: string;
  avatar_url?: string | null;
};

type SearchResult =
  | { type: 'user'; user: UserItem }
  | { type: 'artwork'; artwork: any };

const RECENT_SEARCHES_KEY = 'canvascove_recent_search_users';
const MAX_RECENT_SEARCHES = 5;

export default function SearchScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<UserItem[]>([]);

  const loadRecentSearches = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setRecentSearches(parsed);
      }
    } catch (e) {
      console.error('Failed to load recent searches:', e);
    }
  }, []);

  const saveRecentSearch = useCallback(async (user: UserItem) => {
    try {
      setRecentSearches((prev) => {
        const filtered = prev.filter((u) => u.id !== user.id);
        const updated = [user, ...filtered].slice(0, MAX_RECENT_SEARCHES);

        AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated)).catch((err) =>
          console.error('Failed to persist recent searches:', err)
        );

        return updated;
      });
    } catch (e) {
      console.error('Failed to save recent search:', e);
    }
  }, []);

  const goToUserProfile = useCallback(
    (user: UserItem) => {
      saveRecentSearch(user);
      router.push(`/profile/${user.id}`);
    },
    [router, saveRecentSearch]
  );

  const handleSearch = async () => {
    if (!query.trim()) return;

    try {
      setLoading(true);

      const [artworksRes, usersRes] = await Promise.all([
        supabase
          .from('artworks')
          .select('*, users(username, avatar_url)')
          .or(`title.ilike.%${query}%,description.ilike.%${query}%`)
          .order('created_at', { ascending: false }),

        supabase
          .from('users')
          .select('id, username, avatar_url')
          .ilike('username', `%${query}%`),
      ]);

      if (artworksRes.error || usersRes.error) {
        console.error('Search error:', artworksRes.error || usersRes.error);
        setResults([]);
      } else {
        const combined: SearchResult[] = [
  ...(usersRes.data || []).map((user): SearchResult => ({ type: 'user', user })),
  ...(artworksRes.data || []).map((artwork): SearchResult => ({ type: 'artwork', artwork })),
];
        setResults(combined);
      }
    } catch (err) {
      console.error('Unexpected search failure:', err);
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecentSearches();
  }, [loadRecentSearches]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const delay = setTimeout(() => {
      handleSearch();
    }, 300);

    return () => clearTimeout(delay);
  }, [query]);

  const renderUserRow = (user: UserItem, fromRecent = false) => (
    <TouchableOpacity
      style={styles.userRow}
      onPress={() => goToUserProfile(user)}
      activeOpacity={0.8}
    >
      {user.avatar_url ? (
        <Image source={{ uri: user.avatar_url }} style={styles.avatar} />
      ) : (
        <Ionicons name="person-circle-outline" size={40} color={colors.textSecondary} />
      )}

      <View style={{ marginLeft: 12, flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{user.username}</Text>
        {fromRecent && (
          <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
            Tap to open profile
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );

  const showRecent = !query.trim();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.searchBar}>
        <TextInput
          placeholder="Search people or artworks..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
        />
        <TouchableOpacity
  onPress={() => {
    setQuery('');
    setResults([]);
    router.back();
  }}
  style={styles.closeBtn}
>
  <Ionicons name="close-outline" size={28} color={colors.text} />
</TouchableOpacity>
      </View>

      {showRecent ? (
        <View style={{ flex: 1 }}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            Most recent Searches
          </Text>

          {recentSearches.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              No recent searches yet.
            </Text>
          ) : (
            <FlatList
              data={recentSearches}
              keyExtractor={(item) => `recent-${item.id}`}
              renderItem={({ item }) => renderUserRow(item, true)}
              keyboardShouldPersistTaps="handled"
            />
          )}
        </View>
      ) : loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
      ) : results.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No results found.</Text>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, index) =>
            item.type === 'artwork' ? `art-${item.artwork.id}` : `user-${item.user.id}-${index}`
          }
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            if (item.type === 'artwork') {
              return <ArtCard artwork={item.artwork} />;
            }

            if (item.type === 'user') {
              return renderUserRow(item.user);
            }

            return null;
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 10,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontSize: 16,
  },
  closeBtn: {
    marginLeft: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingHorizontal: 16,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  empty: {
    textAlign: 'center',
    marginTop: 30,
    fontSize: 16,
  },
});