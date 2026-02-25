import React from "react";
import { Modal, View, Image, TouchableOpacity, Text, StyleSheet } from "react-native";

// Match the common props your app likely uses
export default function ImageViewing({
  visible,
  images = [],
  imageIndex = 0,
  onRequestClose,
}: any) {
  const uri = images?.[imageIndex]?.uri;

  return (
    <Modal visible={!!visible} transparent={false} onRequestClose={onRequestClose}>
      <View style={styles.container}>
        <TouchableOpacity style={styles.close} onPress={onRequestClose}>
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>

        {!!uri ? (
          <Image source={{ uri }} style={styles.image} resizeMode="contain" />
        ) : (
          <Text style={styles.text}>No image</Text>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "black", justifyContent: "center", alignItems: "center" },
  image: { width: "100%", height: "100%" },
  close: { position: "absolute", top: 16, right: 16, zIndex: 10, padding: 10 },
  closeText: { color: "white", fontSize: 22 },
  text: { color: "white" },
});