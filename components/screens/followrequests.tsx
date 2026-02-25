// app/components/screens/FollowRequestsScreen.tsx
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

type FollowRequest = {
  id: string;
  requester_id: string;
  requested_id: string; // not target_id
  status: "pending" | "approved" | "denied";
  requested_at: string;
  requester: {
    id: string;
    username: string;
    avatar_url?: string;
  };
};


export default function FollowRequestsScreen() {
  const { colors } = useTheme();
  const [requests, setRequests] = useState<FollowRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<string[]>([]);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("User not logged in");

    // Example corrected Supabase query
const { data, error } = await supabase
  .from("follow_requests")
  .select(`
    id,
    requester_id,
    requested_id,
    status,
    requested_at,
    requester:users!follow_requests_requester_id_fkey(id, username, avatar_url)
  `)
  .eq("requested_id", user.id)
  .eq("status", "pending")
  .order("requested_at", { ascending: false });


      if (error) throw error;
      setRequests(data || []);
    } catch (err) {
      console.error("Error fetching follow requests:", err);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleAccept = async (request: FollowRequest) => {
  setProcessingIds((prev) => [...prev, request.id]);

  try {
    // 1️⃣ Update request status to approved
    const { error: updateError } = await supabase
      .from("follow_requests")
      .update({ status: "approved" })
      .eq("id", request.id);

    if (updateError) throw updateError;

    // 2️⃣ Insert accepted follow explicitly
    const { error: followError } = await supabase
      .from("follows")
      .upsert(
        [
          {
            follower_id: request.requester_id,
            followed_id: request.requested_id,
            status: "accepted",
            is_confirmed: true,
          },
        ],
        { onConflict: "follower_id,followed_id" }
      );

    if (followError) throw followError;

    // 3️⃣ Remove from local list (cleaner UX)
    setRequests((prev) => prev.filter((r) => r.id !== request.id));
  } catch (err) {
    console.error("Accept request error:", err);
    Alert.alert("Error", "Failed to accept follow request.");
  } finally {
    setProcessingIds((prev) => prev.filter((id) => id !== request.id));
  }
};



  const handleDeny = async (request: FollowRequest) => {
    setProcessingIds((prev) => [...prev, request.id]);
    try {
      const { error } = await supabase
        .from("follow_requests")
        .update({ status: "denied" })
        .eq("id", request.id);

      if (error) throw error;

      setRequests((prev) =>
        prev.map((r) =>
          r.id === request.id ? { ...r, status: "denied" } : r
        )
      );
    } catch (err) {
      console.error("Deny request error:", err);
      Alert.alert("Error", "Failed to deny follow request.");
    } finally {
      setProcessingIds((prev) => prev.filter((id) => id !== request.id));
    }
  };

  if (loading) return <ActivityIndicator size="large" style={{ flex: 1 }} />;

  if (!requests.length)
    return (
      <View style={styles.center}>
        <Text style={{ color: "#666" }}>No follow requests.</Text>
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
            {item.requester.avatar_url && (
              <Image
                source={{ uri: item.requester.avatar_url }}
                style={styles.avatar}
              />
            )}
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "500", fontSize: 16 }}>
                {item.requester.username}
              </Text>
              <Text style={{ color: "#999", fontSize: 12, marginTop: 2 }}>
                Requested: {new Date(item.requested_at).toLocaleDateString()}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", marginTop: 12, gap: 8 }}>
            {item.status === "pending" && (
              <>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: "#3d40ff" }]}
                  disabled={processingIds.includes(item.id)}
                  onPress={() => handleAccept(item)}
                >
                  <Text style={{ color: "#fff", fontWeight: "600" }}>
                    Accept
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.button, { backgroundColor: "#dc3545" }]}
                  disabled={processingIds.includes(item.id)}
                  onPress={() => handleDeny(item)}
                >
                  <Text style={{ color: "#fff", fontWeight: "600" }}>
                    Deny
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {item.status === "approved" && (
              <View style={[styles.button, { backgroundColor: "#28a745" }]}>
                <Text style={{ color: "#fff", fontWeight: "600" }}>Approved</Text>
              </View>
            )}

            {item.status === "denied" && (
              <View style={[styles.button, { backgroundColor: "#dc3545" }]}>
                <Text style={{ color: "#fff", fontWeight: "600" }}>Denied</Text>
              </View>
            )}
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
    borderWidth: 2,
    borderRadius: 12,
    marginBottom: 16,
    backgroundColor: "transparent",
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  button: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
