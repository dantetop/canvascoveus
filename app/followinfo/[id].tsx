// app/followinfo/[id].tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "lib/supabase";
import { useTheme } from "@components/ThemeSettings";

export default function FollowInfo() {
  const { id: userId, tab } = useLocalSearchParams<{
    id: string;
    tab?: "followers" | "following";
  }>();
  const { colors } = useTheme();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState(tab || "followers");
  const [list, setList] = useState<any[]>([]);

  useEffect(() => {
    if (!userId) return;
    fetchList();
  }, [userId, activeTab]);

  const fetchList = async () => {
    try {
      let users: any[] = [];

      if (activeTab === "followers") {
        const { data, error } = await supabase
          .from("follows")
          .select("follower_id, users!follows_follower_id_fkey(id, username, avatar_url)")
          .eq("followed_id", userId);

        if (error) console.error("Error fetching followers:", error);
        else users = data?.map((f) => f.users) || [];
      } else {
        const { data, error } = await supabase
          .from("follows")
          .select("followed_id, users!follows_followed_id_fkey(id, username, avatar_url)")
          .eq("follower_id", userId);

        if (error) console.error("Error fetching following:", error);
        else users = data?.map((f) => f.users) || [];
      }

      setList(users);
    } catch (err) {
      console.error("Error fetching follow list:", err);
      setList([]);
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.row}
      onPress={() => router.push(`/profile/${item.id}`)}
    >
      <View style={styles.avatarContainer}>
        <Image
          source={{ uri: item.avatar_url || "https://placehold.co/50x50" }}
          style={styles.avatar}
        />
      </View>
      <Text style={[styles.username, { color: colors.text }]}>{item.username}</Text>
    </TouchableOpacity>
  );

  if (!userId)
    return <Text style={{ color: colors.text, textAlign: "center", marginTop: 20 }}>No user selected.</Text>;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "followers" && [styles.activeTab, { borderBottomColor: colors.primary }]]}
          onPress={() => setActiveTab("followers")}
        >
          <Text style={[styles.tabText, { color: colors.text }]}>Followers</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === "following" && [styles.activeTab, { borderBottomColor: colors.primary }]]}
          onPress={() => setActiveTab("following")}
        >
          <Text style={[styles.tabText, { color: colors.text }]}>Following</Text>
        </TouchableOpacity>
      </View>

      {/* List */}
      {list.length === 0 ? (
        <Text style={{ color: colors.text, textAlign: "center", marginTop: 20 }}>
          No users found.
        </Text>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 80 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#ccc" },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12 },
  activeTab: { borderBottomWidth: 2 },
  tabText: { fontSize: 16, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", padding: 12 },
  avatarContainer: { width: 40, height: 40, borderRadius: 20, overflow: "hidden", marginRight: 12 },
  avatar: { width: "100%", height: "100%" },
  username: { fontSize: 16, fontWeight: "500" },
});
