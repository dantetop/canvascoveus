import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";

// ✅ IMPORTANT:
// Copy the exact props type from your native SharedArtCard and paste it here.
type Props = any;

export default function SharedArtCard(props: Props) {
  // You can destructure whatever your card needs.
  // Example (change these to your real prop names):
  const artwork = (props as any).artwork ?? (props as any).item ?? null;

  const mediaUri =
    artwork?.image_url ||
    artwork?.media_url ||
    artwork?.url ||
    artwork?.thumbnail_url ||
    null;

  return (
    <View style={styles.card}>
      {!!mediaUri && (
        <Image source={{ uri: mediaUri }} style={styles.media} resizeMode="cover" />
      )}

      <View style={styles.meta}>
        <Text style={styles.title} numberOfLines={2}>
          {artwork?.title ?? "Post"}
        </Text>

        {!!artwork?.description && (
          <Text style={styles.desc} numberOfLines={3}>
            {artwork.description}
          </Text>
        )}

        {/* Keep buttons minimal on web */}
        {!!(props as any).onPress && (
          <TouchableOpacity onPress={(props as any).onPress} style={styles.btn}>
            <Text style={styles.btnText}>Open</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: "#222" },
  media: { width: "100%", height: 320 },
  meta: { padding: 12, gap: 8 },
  title: { fontSize: 16, fontWeight: "600" },
  desc: { opacity: 0.8 },
  btn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: "#333", alignSelf: "flex-start" },
  btnText: { fontSize: 14, fontWeight: "600" },
});