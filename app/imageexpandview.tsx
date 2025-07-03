// app/imageexpandview.tsx
export const options = {
  href: null, // Hides from tab bar
};
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function ImageExpandView() {
  const { imageUrl } = useLocalSearchParams();
  const router = useRouter();

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => router.back()} style={styles.closeButton}>
        <Ionicons name="close" size={32} color="#fff" />
      </TouchableOpacity>
      {typeof imageUrl === 'string' && (
        <Image
          source={{ uri: imageUrl }}
          style={styles.image}
          resizeMode="contain"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 1,
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
