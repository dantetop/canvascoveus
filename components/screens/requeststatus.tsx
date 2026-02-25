// app/components/screens/JoinRequestMember.tsx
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
  status: "pending" | "approved" | "denied";
  requested_at: string;
};

type CoveMemberRequest = JoinRequest & {
  cove: {
    id: string;
    name: string;
    cover_photo_url?: string;
  };
};

export default function MemberJoinRequestsScreen() {
  const { colors } = useTheme();
  const [requests, setRequests] = useState<CoveMemberRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<string[]>([]);

  // Fetch join requests for the current member
  const fetchRequests = async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("User not logged in");

      const { data, error } = await supabase
        .from("cove_join_requests")
        .select(`
          id,
          cove_id,
          status,
          requested_at,
          cove:coves(id, name, cover_photo_url)
        `)
        .eq("user_id", user.id)
        .order("requested_at", { ascending: false });

      if (error) throw error;
      setRequests(data || []);
    } catch (err) {
      console.error("Error fetching member requests:", err);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  // Cancel a pending request
  const handleCancel = async (requestId: string) => {
    setProcessingIds((prev) => [...prev, requestId]);
    try {
      const { error } = await supabase
        .from("cove_join_requests")
        .delete()
        .eq("id", requestId);
      if (error) throw error;

      setRequests((prev) => prev.filter((r) => r.id !== requestId));
    } catch (err) {
      console.error("Cancel error:", err);
      Alert.alert("Error", "Could not cancel request. Please try again.");
    } finally {
      setProcessingIds((prev) => prev.filter((id) => id !== requestId));
    }
  };

  // Close (hide) approved or denied request
  const handleClose = (requestId: string) => {
    setRequests((prev) => prev.filter((r) => r.id !== requestId));
  };

  if (loading) return <ActivityIndicator size="large" style={{ flex: 1 }} />;

  if (!requests.length)
    return (
      <View style={styles.center}>
        <Text style={{ color: "#666" }}>No join requests.</Text>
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
            {item.cove.cover_photo_url && (
              <Image
                source={{ uri: item.cove.cover_photo_url }}
                style={styles.avatar}
              />
            )}
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={{ fontWeight: "600", fontSize: 16 }}>
                {item.cove.name}
              </Text>
              <Text style={{ color: "#999", fontSize: 12, marginTop: 2 }}>
                Requested: {new Date(item.requested_at).toLocaleDateString()}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: "row", marginTop: 12, gap: 8 }}>
            {item.status === "pending" && (
              <TouchableOpacity
                style={[styles.button, { backgroundColor: "#dc3545" }]}
                disabled={processingIds.includes(item.id)}
                onPress={() => handleCancel(item.id)}
              >
                <Text style={{ color: "#fff", fontWeight: "600" }}>Pending | Cancel</Text>
              </TouchableOpacity>
            )}

            {item.status === "approved" && (
              <>
                <View style={[styles.button, { backgroundColor: "#28a745" }]}>
                  <Text style={{ color: "#fff", fontWeight: "600" }}>Approved</Text>
                </View>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: "#6c757d" }]}
                  onPress={() => handleClose(item.id)}
                >
                  <Text style={{ color: "#fff", fontWeight: "600" }}>Close</Text>
                </TouchableOpacity>
              </>
            )}

            {item.status === "denied" && (
              <>
                <View style={[styles.button, { backgroundColor: "#dc3545" }]}>
                  <Text style={{ color: "#fff", fontWeight: "600" }}>Denied</Text>
                </View>
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: "#6c757d" }]}
                  onPress={() => handleClose(item.id)}
                >
                  <Text style={{ color: "#fff", fontWeight: "600" }}>Close</Text>
                </TouchableOpacity>
              </>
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
    justifyContent: "center",
  },
});
