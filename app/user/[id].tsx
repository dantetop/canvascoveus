// app/user/[id].tsx
import React, { useEffect, useState } from "react";
import { View, Text, Image, ActivityIndicator, StyleSheet } from "react-native";
import { supabase } from "lib/supabase";
import { useTheme } from "@components/ThemeSettings";
import { FlashList } from "@shopify/flash-list";
import ArtCard from "@components/ArtCard";
import { useLocalSearchParams } from "expo-router";

export default function UserProfileScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams();

  const [user, setUser] = useState<any>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const PAGE_SIZE = 6;

  const fetchUserData = async () => {
    if (!id) return;
    try {
      const { data: userData, error } = await supabase
        .from("users")
        .select("id, username, avatar_url, banner_url, bio")
        .eq("id", id)
        .single();
      if (error) throw error;
      setUser(userData);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchArtworks = async (pageNumber = 0) => {
    if (!id) return;

    const from = pageNumber * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    try {
      const { data, error } = await supabase
        .from("artworks")
        .select("*, users(username, avatar_url)")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .range(from, to);

      if (error) throw error;

      if (pageNumber === 0) setArtworks(data || []);
      else setArtworks((prev) => [...prev, ...(data || [])]);

      setHasMore((data?.length || 0) === PAGE_SIZE);
      setPage(pageNumber + 1);
    } catch (err) {
      console.error("Error fetching artworks:", err);
    }
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      await fetchUserData();
      await fetchArtworks(0);
      setLoading(false);
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.notFoundText, { color: colors.text }]}>User not found</Text>
      </View>
    );
  }

  // Header component for user info
  const renderHeader = () => (
    <View style={{ marginBottom: 16 }}>
      <Image
        source={{ uri: user.banner_url || "https://placehold.co/400x200" }}
        style={styles.banner}
      />
      <View style={[styles.headerContainer, { paddingHorizontal: 16 }]}>
        <Image
          source={{ uri: user.avatar_url || "https://placehold.co/100x100" }}
          style={styles.avatar}
        />
        <Text style={[styles.username, { color: colors.text }]}>{user.username}</Text>
        <Text style={[styles.bio, { color: colors.text }]}>{user.bio}</Text>
      </View>
    </View>
  );

  return (
    <FlashList
      data={artworks}
      estimatedItemSize={400}
      keyExtractor={(item) => item.id?.toString() ?? Math.random().toString()}
      renderItem={({ item }) => <ArtCard artwork={item} isVisible={true} />}
      ListHeaderComponent={renderHeader}
      onEndReached={() => {
        if (hasMore) fetchArtworks(page);
      }}
      onEndReachedThreshold={0.1}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 80, backgroundColor: colors.background }}
      ListEmptyComponent={
        <Text
          style={{
            color: colors.text,
            padding: 16,
            textAlign: "center",
            fontSize: 14,
          }}
        >
          This user hasn't posted anything yet.
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  notFoundText: { fontSize: 16, fontWeight: "600" },
  banner: { width: "100%", height: 200 },
  headerContainer: { alignItems: "center", marginTop: -40 },
  avatar: { width: 80, height: 80, borderRadius: 40 },
  username: { fontSize: 18, fontWeight: "bold", marginTop: 8 },
  bio: { fontSize: 14, textAlign: "center", marginTop: 4 },
});
