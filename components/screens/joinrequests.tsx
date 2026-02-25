// app/components/screens/JoinRequests.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import { supabase } from "lib/supabase";
import { useTheme } from "@components/ThemeSettings";

type JoinRequest = {
  id: string;
  cove_id: string;
  user_id: string;
  status: string;
  user: {
    id: string;
    username: string;
    avatar_url: string;
    bio: string;
    created_at: string;
  };
};

export default function JoinRequestsScreen() {
  const { colors } = useTheme();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<string[]>([]);

  // Fetch all pending requests for coves you own
  const fetchRequests = async () => {
    setLoading(true);
    try {
      // Get current user
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("User not logged in");

      // Get all coves owned by the user
      const { data: coves, error: covesError } = await supabase
        .from("coves")
        .select("id")
        .eq("owner_id", user.id);

      if (covesError) throw covesError;
      if (!coves?.length) {
        setRequests([]);
        setLoading(false);
        return;
      }

      const coveIds = coves.map((c) => c.id);

  
const { data, error } = await supabase
  .from("cove_join_requests")
  .select(`
    id,
    cove_id,
    user_id,
    status,
    requested_at,
    user:users(
      id,
      username,
      avatar_url,
      bio,
      created_at
    )
  `)
  .in("cove_id", coveIds)
  .eq("status", "pending")
  .order("requested_at", { ascending: true });


      if (error) throw error;
      setRequests(data || []);
    } catch (err) {
      console.error("Error fetching requests:", err);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  // Accept / Deny
  const handleDecision = async (
    requestId: string,
    userId: string,
    coveId: string,
    decision: "accept" | "deny"
  ) => {
    setProcessingIds((prev) => [...prev, requestId]);

    try {
      if (decision === "accept") {
        const { error: joinError } = await supabase.from("cove_members").insert({
          cove_id: coveId,
          user_id: userId,
          role: "member",
        });
        if (joinError) throw joinError;
      }

      const { error: deleteError } = await supabase
        .from("cove_join_requests")
        .delete()
        .eq("id", requestId);
      if (deleteError) throw deleteError;

      await supabase
        .from("notifications")
        .update({ read: true })
        .eq("cove_id", coveId)
        .eq("from_user_id", userId)
        .eq("type", "join_request");

      setRequests((prev) => prev.filter((r) => r.id !== requestId));
    } catch (err) {
      console.error("Decision error:", err);
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setProcessingIds((prev) => prev.filter((id) => id !== requestId));
    }
  };

  if (loading)
    return <ActivityIndicator size="large" style={{ flex: 1 }} />;

  if (!requests.length)
    return (
      <View style={styles.center}>
        <Text style={{ color: "#666" }}>No pending join requests.</Text>
      </View>
    );

  return (
    <FlatList
      data={requests}
      keyExtractor={(item) => item.id}
      contentContainerStyle={{ padding: 16 }}
      renderItem={({ item }) => (
        <View style={[styles.card, { borderColor: colors.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Image
              source={{ uri: item.user.avatar_url }}
              style={styles.avatar}
            />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={{ fontWeight: "600", fontSize: 16 }}>
                {item.user.username}
              </Text>
              <Text style={{ color: "#666", marginTop: 2 }}>
                {item.user.bio || "No bio"}
              </Text>
              <Text style={{ color: "#999", fontSize: 12, marginTop: 2 }}>
                Joined: {new Date(item.user.created_at).toLocaleDateString()}
              </Text>
              <Text style={{ color: "#999", fontSize: 12, marginTop: 2 }}>
                Cove ID: {item.cove_id}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", marginTop: 12 }}>
            <TouchableOpacity
  style={[styles.button, { backgroundColor: "#28a745" }]}
  disabled={processingIds.includes(item.id)}
  onPress={() =>
    handleDecision(item.id, item.user_id, item.cove_id, "accept")
  }
>
  <Text style={{ color: "#fff", fontWeight: "600" }}>Accept</Text>
</TouchableOpacity>

<TouchableOpacity
  style={[styles.button, { backgroundColor: "#dc3545", marginLeft: 12 }]}
  disabled={processingIds.includes(item.id)}
  onPress={() =>
    handleDecision(item.id, item.user_id, item.cove_id, "deny")
  }
>
  <Text style={{ color: "#fff", fontWeight: "600" }}>Deny</Text>
</TouchableOpacity>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  card: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: "#fff",
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  button: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
});
