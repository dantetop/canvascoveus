import React from 'react';
import { View, Image, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';

const { width } = Dimensions.get('window');
const itemSize = (width - 60) / 3;

interface ExploreGridProps {
  images: string[];
  onImagePress?: (index: number) => void;
}

export default function ExploreGrid({ images, onImagePress }: ExploreGridProps) {
  return (
    <View style={styles.grid}>
      {images.map((image, index) => (
        <TouchableOpacity
          key={index}
          style={styles.gridItem}
          onPress={() => onImagePress?.(index)}
        >
          <Image source={{ uri: image }} style={styles.gridImage} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  gridItem: {
    width: itemSize,
    height: itemSize,
    marginBottom: 10,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1a1a1a',
    elevation: 4,
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  gridImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
});