import React from 'react';
import { Modal, View, Text, Pressable, StyleSheet, ScrollView, FlatList } from 'react-native';

export type GiftType = {
  id: string;
  emoji: string;
  label: string;
  coin_cost: number;
};

export default function GiftBoxModal({
  visible,
  onClose,
  gifts,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  gifts: GiftType[];
  onPick: (gift: GiftType) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Tap outside to close */}
      <Pressable style={styles.backdrop} onPress={onClose} />

      {/* Bottom sheet */}
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>Gifts</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>✕</Text>
          </Pressable>
        </View>

        <FlatList
          data={gifts}
          keyExtractor={(g) => g.id}
          numColumns={4}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onPick(item)}
              android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
              style={({ pressed }) => [
                styles.gift,
                pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] },
              ]}
            >
              <Text style={styles.emoji}>{item.emoji}</Text>
              <Text style={styles.label} numberOfLines={1}>
                {item.label}
              </Text>
              <Text style={styles.cost}>{item.coin_cost} coins</Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 14,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: '#121212',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: { color: '#fff', fontSize: 18, fontWeight: '800' },
  close: { color: '#fff', fontSize: 18, fontWeight: '900' },

  gift: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden', // important for Android ripple clipping
  },
  emoji: { fontSize: 28 },
  label: { color: '#fff', fontSize: 12, fontWeight: '700', marginTop: 6 },
  cost: { color: 'rgba(255,255,255,0.75)', fontSize: 10, marginTop: 2 },
});
