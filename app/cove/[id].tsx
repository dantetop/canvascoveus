// app/cove/[id].tsx
import { useLocalSearchParams } from "expo-router";
import { supabase } from "lib/supabase";
import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
} from "react-native";

import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system";
import { Buffer } from "buffer";
import { useTheme } from "@components/ThemeSettings";
import { Ionicons } from "@expo/vector-icons";
import ImageViewing from "react-native-image-viewing";

export default function CoveScreen() {
  const { id } = useLocalSearchParams();
  const { colors } = useTheme();
  const [cove, setCove] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [newPost, setNewPost] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [membership, setMembership] = useState<"owner" | "member" | null>(null);

  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [openCommentFor, setOpenCommentFor] = useState<string | null>(null); // track which post's comment box is open
  const [commentText, setCommentText] = useState<{ [key: string]: string }>({}); //
  const styles = makeStyles(colors);
  const [checked, setChecked] = useState(false);

  const [isImageViewerVisible, setIsImageViewerVisible] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [imageUrls, setImageUrls] = useState<{ uri: string }[]>([]);



  
const [currentUser, setCurrentUser] = useState<any>(null);

useEffect(() => {
  if (!id) return;

  const fetchData = async () => {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user); // store for later
    const userId = user?.id;

    const { data: coveData } = await supabase
      .from("coves")
      .select("*")
      .eq("id", id)
      .single();
    setCove(coveData);

    let role: "owner" | "member" | null = null;
    if (coveData && userId) {
      if (coveData.owner_id === userId) role = "owner";
      else {
        const { data: memberData } = await supabase
          .from("cove_members")
          .select("*")
          .eq("cove_id", id)
          .eq("user_id", userId)
          .single();
        if (memberData) role = "member";
      }
    }
    setMembership(role);

    // Fetch posts with likes, comments, bookmarks
    let postsData: any[] = [];
    if (role) {
      const { data, error } = await supabase
        .from("cove_posts")
        .select(`
          *,
          users(username, avatar_url),
          cove_post_likes (user_id),
          cove_post_comments (*, users(username, avatar_url)),
          cove_post_bookmarks (user_id)
        `)
        .eq("cove_id", id)
        .order("created_at", { ascending: false });

      if (error) console.error("Error fetching posts:", error);
      else {
        postsData = data.map((post: any) => ({
          ...post,
          likes_count: post.cove_post_likes?.length || 0,
          liked: post.cove_post_likes?.some((l: any) => l.user_id === userId),
          bookmarked: post.cove_post_bookmarks?.some((b: any) => b.user_id === userId),
          comments: post.cove_post_comments || [],
        }));
      }
    }

    setPosts(postsData);
    setLoading(false);
  };

  fetchData();
}, [id]);

  // Open gallery to select image
  const openGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      return Alert.alert("Permission required", "Media library permission is needed.");
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });

    if (!result.canceled) setSelectedImageUri(result.assets[0].uri);
  };

  // Upload image to Supabase Storage
  const uploadImage = async (uri: string): Promise<string | null> => {
  try {
    const ext = uri.split(".").pop() || "jpg";
    const fileName = `${Date.now()}.${ext}`;
    const filePath = `posts/${fileName}`;

    const formData = new FormData();
    formData.append("file", {
      uri,
      name: fileName,
      type: `image/${ext}`,
    } as any);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) throw new Error("No session");

    const res = await fetch(
      `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/cove_posts/${filePath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: formData,
      }
    );

    if (!res.ok) {
      const text = await res.text();
      throw new Error(text);
    }

    const { data } = supabase.storage
      .from("cove_posts")
      .getPublicUrl(filePath);

    return data.publicUrl;
  } catch (err) {
    console.error("UPLOAD ERROR:", err);
    return null;
  }
};


  // Create post
    const handleCreatePost = async () => {
    if (!newPost.trim() && !selectedImageUri) return; // must have text or image
    setSubmitting(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      return;
    }

    let imageUrl: string | null = null;
    if (selectedImageUri) {
      setUploading(true);
      const uploadedUrl = await uploadImage(selectedImageUri);
      if (!uploadedUrl) {
        Alert.alert("Upload failed");
        setUploading(false);
        setSubmitting(false);
        return;
      }
      imageUrl = uploadedUrl;
      setUploading(false);
    }

    const { data, error } = await supabase
      .from("cove_posts")
      .insert({
        cove_id: String(id),
        user_id: user.id,
        content: newPost.trim() || null,
        image_url: imageUrl,
      })
      .select("*, users(username, avatar_url)")
      .single();

    if (!error && data) {
      setPosts((prev) => [data, ...prev]);
      setNewPost("");
      setSelectedImageUri(null);
    }

    setSubmitting(false);
  };
  
  // Join Cove
const handleJoinCove = async (coveId: string) => {
  try {
    // 1️⃣ Get current user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) return Alert.alert("Error", "You must be logged in.");

    // 2️⃣ Fetch the cove (use maybeSingle instead of limit(1))
    const { data: cove, error: coveError } = await supabase
      .from("coves")
      .select("id, is_private")
      .eq("id", coveId)
      .maybeSingle(); // <-- key change

    if (coveError || !cove) return Alert.alert("Error", "Cove not found.");

    // 3️⃣ Check if user is already a member (also maybeSingle)
    const { data: existingMember, error: memberError } = await supabase
      .from("cove_members")
      .select("id")
      .eq("cove_id", coveId)
      .eq("user_id", user.id)
      .maybeSingle(); // <-- key change

    if (memberError) return Alert.alert("Error", "Failed to check membership.");
    if (existingMember) return Alert.alert("Info", "You are already a member of this Cove.");

    // 4️⃣ Handle private vs public
    if (cove.is_private) {
      // Add to join requests
      const { error } = await supabase.from("cove_join_requests").insert({
        cove_id: coveId,
        user_id: user.id,
        status: "pending",
      });
      if (error) return Alert.alert("Network Request error.");
      Alert.alert("Request sent", "Waiting for approval.");
    } else {
      // Directly add to members
      const { error } = await supabase.from("cove_members").insert({
        cove_id: coveId,
        user_id: user.id,
        role: "member",
      });
      if (error) return Alert.alert("Error", "Failed to join cove.");
      setMembership("member");
      Alert.alert("Joined Cove", "You are now a member!");
    }
  } catch (err: any) {
    console.error("Join Cove Error:", err);
    Alert.alert("Error", err.message || "Something went wrong.");
  }
};




  const handleToggleLike = async (postId: string) => {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Alert.alert("Login required");

  // Check if already liked
  const { data: existing } = await supabase
    .from("cove_post_likes")
    .select("*")
    .eq("post_id", postId)
    .eq("user_id", user.id)
    .single();

  if (existing) {
    await supabase.from("cove_post_likes").delete()
      .eq("id", existing.id);
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, likes_count: (p.likes_count || 1) - 1, liked: false } : p
      )
    );
  } else {
    await supabase.from("cove_post_likes").insert({
      post_id: postId,
      user_id: user.id,
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, likes_count: (p.likes_count || 0) + 1, liked: true } : p
      )
    );
  }
};

const handleAddComment = async (postId: string, content: string) => {
  if (!content.trim()) return;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Alert.alert("Login required");

  const { data: comment } = await supabase
    .from("cove_post_comments")
    .insert({
      post_id: postId,
      user_id: user.id,
      content: content.trim(),
    })
    .select(`*, users(username, avatar_url)`)
    .single();

  setPosts((prev) =>
    prev.map((p) =>
      p.id === postId ? { ...p, comments: [...(p.comments || []), comment] } : p
    )
  );
};

const handleToggleBookmark = async (postId: string) => {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Alert.alert("Login required");

  const { data: existing } = await supabase
    .from("cove_post_bookmarks")
    .select("*")
    .eq("post_id", postId)
    .eq("user_id", user.id)
    .single();

  if (existing) {
    await supabase.from("cove_post_bookmarks").delete().eq("id", existing.id);
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, bookmarked: false } : p
      )
    );
  } else {
    await supabase.from("cove_post_bookmarks").insert({
      post_id: postId,
      user_id: user.id,
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, bookmarked: true } : p
      )
    );
  }
};

const handleDeletePost = async (postId: string) => {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Alert.alert("Login required");

  Alert.alert("Delete Post?", "Are you sure?", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Delete",
      style: "destructive",
      onPress: async () => {
        const { error } = await supabase.from("cove_posts").delete().eq("id", postId);
        if (!error) {
          setPosts((prev) => prev.filter((p) => p.id !== postId));
        }
      },
    },
  ]);
};

const handleUpdateCove = async (updates: Partial<{ cover_photo_url: string; name: string; description: string }>) => {
  if (!cove) return;
  const { error, data } = await supabase
    .from("coves")
    .update(updates)
    .eq("id", cove.id)
    .select()
    .single();

  if (error) {
    console.error("Update Cove error:", error);
    Alert.alert("Error", "Failed to update Cove.");
    return;
  }
  setCove(data); // refresh state
};

const handleDeleteCove = () => {
  Alert.alert("Delete Cove?", "This will remove all posts and members. Are you sure?", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Delete",
      style: "destructive",
      onPress: async () => {
        const { error } = await supabase.from("coves").delete().eq("id", cove.id);
        if (error) {
          console.error("Delete Cove error:", error);
          Alert.alert("Error", "Failed to delete Cove.");
          return;
        }
        Alert.alert("Deleted", "Your Cove has been deleted.");
        // Optionally navigate away
      },
    },
  ]);
};


 return (
  <View style={{ flex: 1, backgroundColor: colors.background, padding: 16 }}>
    {/* Cove header */}
    {!membership && cove && (
      <View style={{ marginBottom: 16 }}>
        {cove.cover_photo_url && (
          <Image
            source={{ uri: cove.cover_photo_url }}
            style={{ width: "100%", height: 150, borderRadius: 12 }}
            resizeMode="cover"
          />
        )}
        <Text style={{ fontSize: 22, fontWeight: "bold", marginTop: 12, color: colors.text }}>
          {cove.name}
        </Text>
        <Text style={{ marginTop: 6, color: colors.text }}>{cove.description}</Text>
      </View>
    )}

    {/* Community Rules + Checkbox + Join */}
    {!membership && (
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
        <Text style={{ fontSize: 20, fontWeight: "bold", color: colors.text, marginBottom: 12 }}>
          Community Rules
        </Text>

        <View style={{ marginBottom: 16 }}>
          <Text style={{ color: colors.text, marginBottom: 8 }}>
            1. <Text style={{ fontWeight: "bold" }}>No Bullying</Text> – Everyone deserves to feel safe here.
          </Text>
          <Text style={{ color: colors.text, marginBottom: 8 }}>
            2. <Text style={{ fontWeight: "bold" }}>No Hateful Speech</Text> – Racism, sexism, homophobia, or any hate speech is not allowed.
          </Text>
          <Text style={{ color: colors.text, marginBottom: 8 }}>
            3. <Text style={{ fontWeight: "bold" }}>No Spam</Text> – Keep content meaningful; avoid repeated posts or irrelevant links.
          </Text>
          <Text style={{ color: colors.text, marginBottom: 8 }}>
            4. <Text style={{ fontWeight: "bold" }}>No Prohibited Items</Text> – Illegal or restricted products are banned.
          </Text>
          <Text style={{ color: colors.text, marginBottom: 8 }}>
            5. <Text style={{ fontWeight: "bold" }}>Respect Everyone</Text> – Treat all members with kindness and fairness.
          </Text>
        </View>

        {/* Checkbox */}
        <TouchableOpacity
          style={{ flexDirection: "row", alignItems: "center", marginBottom: 16 }}
          onPress={() => setChecked(!checked)}
        >
          <Ionicons
            name={checked ? "checkbox" : "square-outline"}
            size={24}
            color={colors.primary}
            style={{ marginRight: 8 }}
          />
          <Text style={{ color: colors.text }}>I have read and agree to follow the community rules</Text>
        </TouchableOpacity>

        {/* Join Button */}
        <TouchableOpacity
  style={{
    backgroundColor: checked ? colors.primary : colors.card,
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
  }}
onPress={() => handleJoinCove(String(id))}
  disabled={!checked}
>
  <Text style={{ color: checked ? "#fff" : colors.textSecondary, fontWeight: "600" }}>
    {cove?.is_private ? "Request to Join" : "Join Cove"}
  </Text>
</TouchableOpacity>
      </ScrollView>
    )}

    {/* Posts + FlatList for member/owner */}
    {(membership === "member" || membership === "owner") && (
      <FlatList
  style={{ flex: 1 }}
  data={posts}
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => (
    <View
      style={{
        marginBottom: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
      }}
    >
      {/* Post header */}
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {item.users?.avatar_url && (
          <Image
            source={{ uri: item.users.avatar_url }}
            style={{ width: 32, height: 32, borderRadius: 16, marginRight: 8 }}
          />
        )}
        <Text style={{ color: colors.text, fontWeight: "600" }}>
          {item.users?.username || "Unknown"}
        </Text>
      </View>

      {/* Post image */}
      {item.image_url && (
  <TouchableOpacity
    onPress={() => {
      setImageUrls([{ uri: item.image_url }]); // you can add more if multi-image
      setSelectedImageIndex(0);
      setIsImageViewerVisible(true);
    }}
  >
    <Image
      source={{ uri: item.image_url }}
      style={{ width: "100%", height: 200, borderRadius: 12, marginTop: 8 }}
      resizeMode="cover"
    />
  </TouchableOpacity>
)}


      {/* Post content */}
      <Text style={{ marginTop: 8,color: colors.text }}>{item.content}</Text>

     {/* Actions row: like, comment, bookmark, delete */}
  <View style={{ flexDirection: "row", marginTop: 8, justifyContent: "space-between" }}>
    <TouchableOpacity onPress={() => handleToggleLike(item.id)}>
      <Text style={{ color: colors.text, fontSize: 16 }}>{item.liked ? "❤️" : "🤍"} {item.likes_count || 0}</Text>
    </TouchableOpacity>

    <TouchableOpacity onPress={() =>
      setOpenCommentFor(openCommentFor === item.id ? null : item.id)
    }>
      <Text style={{ fontSize: 16, color: colors.text }}>💬 {item.comments?.length || 0}</Text>
    </TouchableOpacity>

    <TouchableOpacity onPress={() => handleToggleBookmark(item.id)}>
      <Text style={{ color: colors.text, fontSize: 16 }}>{item.bookmarked ? "🔖" : "📑"}</Text>
    </TouchableOpacity>

    {(membership === "owner" || item.user_id === currentUser?.id) && (
  <TouchableOpacity onPress={() => handleDeletePost(item.id)}>
    <Text style={{ color: "red", fontSize: 16 }}>🗑️</Text>
  </TouchableOpacity>
)}
  </View>

  {/* Inline comments */}
  <View style={{ marginTop: 8, paddingLeft: 8, }}>
    {item.comments?.map((c: any) => (
      <View key={c.id} style={{ flexDirection: "row", marginBottom: 4, alignItems: "center" }}>
        {c.users?.avatar_url && (
          <Image
            source={{ uri: c.users.avatar_url }}
            style={{ width: 24, height: 24, borderRadius: 12, marginRight: 6 }}
          />
        )}
        <Text style={{ color: colors.text }}>
          <Text style={{ fontWeight: "600", color: colors.text }}>{c.users?.username || "Unknown"}: </Text>
          {c.content}
        </Text>
      </View>
    ))}

    {/* Collapsible Add comment input */}
    {openCommentFor === item.id && (
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
        <TextInput
  placeholder="Add a comment..."
  placeholderTextColor={colors.text}
  value={commentText[item.id] || ""}
  onChangeText={(text) => setCommentText(prev => ({ ...prev, [item.id]: text }))}
  style={{
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.surface,
  }}
/>
        <TouchableOpacity
          style={{
            marginLeft: 8,
            backgroundColor: "#ff6b6b",
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 8,
          }}
          onPress={() => {
            const content = commentText[item.id]?.trim();
            if (content) {
              handleAddComment(item.id, content);
              setCommentText((prev) => ({ ...prev, [item.id]: "" }));
              setOpenCommentFor(null); // optionally close after sending
            }
          }}
        >
          <Text style={{ color: colors.text }}>Send</Text>
        </TouchableOpacity>
      </View>
    )}
  </View>
  <ImageViewing
  images={imageUrls}
  imageIndex={selectedImageIndex}
  visible={isImageViewerVisible}
  onRequestClose={() => setIsImageViewerVisible(false)}
/>
</View>
    
  )}
  ListHeaderComponent={
  cove && (
    <View style={{ marginBottom: 20 }}>
      {/* Cover Photo */}
      {cove.cover_photo_url && (
        <Image
          source={{ uri: cove.cover_photo_url }}
          style={{ width: "100%", height: 150, borderRadius: 12 }}
          resizeMode="cover"
        />
      )}

      {/* Edit cover image icon (owner only) */}
      {membership === "owner" && (
        <TouchableOpacity
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            backgroundColor: "#0008",
            padding: 6,
            borderRadius: 20,
          }}
          onPress={async () => {
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
            });
            if (!result.canceled) {
              const uploadedUrl = await uploadImage(result.assets[0].uri);
              if (uploadedUrl) handleUpdateCove({ cover_photo_url: uploadedUrl });
            }
          }}
        >
          <Ionicons name="pencil" size={20} color="#fff" />
        </TouchableOpacity>
      )}

      {/* Title */}
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: "bold", marginTop: 12 }}>
        {cove.name}
      </Text>

      {/* Description */}
      <Text style={{ color: colors.text, marginTop: 6 }}>
        {cove.description}
      </Text>

      {/* Delete button */}
      {membership === "owner" && (
        <TouchableOpacity
          style={{
            marginTop: 12,
            padding: 12,
            backgroundColor: "red",
            borderRadius: 8,
          }}
          onPress={handleDeleteCove}
        >
          <Text style={{ color: "white", fontWeight: "600", textAlign: "center" }}>
            Delete Cove
          </Text>
        </TouchableOpacity>
      )}
    </View>
  )
}
/>
    )}

    {/* Fixed footer for new post input + image picker */}
    {(membership === "member" || membership === "owner") && (
      <View style={{ paddingTop: 8 }}>
        <View
          style={{
            flexDirection: "row",
            borderTopWidth: 1,
            borderColor: colors.border,
            paddingTop: 8,
          }}
        >
          <TextInput
            placeholder="Write something..."
            placeholderTextColor={colors.text}
            value={newPost}
            onChangeText={setNewPost}
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 8,
              padding: 8,
              color: colors.text
            }}
          />
          <TouchableOpacity
            style={[styles.button, submitting && { opacity: 0.6 }]}
            onPress={handleCreatePost}
            disabled={submitting}
          >
            <Text style={{ color: colors.text }}>Post</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={openGallery} style={{ marginTop: 8 }}>
          <Text style={{ color: colors.primary }}>
            {selectedImageUri ? "Change Image" : "Add Image"}
          </Text>
        </TouchableOpacity>

        {selectedImageUri && (
          <Image
            source={{ uri: selectedImageUri }}
            style={{ width: "100%", height: 200, borderRadius: 12, marginTop: 8 }}
            resizeMode="cover"
          />
        )}
      </View>
    )}

    {/* Message for non-members */}
    {!membership && (
      <Text style={{ color: colors.text, marginTop: 12 }}>
        Join this Cove to see posts and participate.
      </Text>
    )}
  </View>
);
}

const makeStyles = (colors: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    title: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: 15,
    },
    description: {
      fontSize: 14,
      color: colors.textSecondary,
      marginTop: 6,
    },
    button: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 8,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    buttonText: {
      color: colors.text,
      fontWeight: "600",
    },
    postCard: {
      marginBottom: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      padding: 12,
  },
  ruleBox: {
    marginBottom: 20,
  },
  rule: {
    fontSize: 16,
    marginBottom: 12,
    lineHeight: 22,
  },
  bold: {
    fontWeight: "bold",
  },
  checkboxContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 25,
  },
  checkboxLabel: {
    marginLeft: 10,
    fontSize: 15,
    flex: 1,
  },
  joinButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  joinText: {
    fontSize: 16,
    fontWeight: "600",
  },
  });
