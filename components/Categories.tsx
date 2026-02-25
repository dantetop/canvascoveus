// app/categories.tsx

import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';

const ALL_CATEGORIES = [
  'Painting', 'Drawing', 'Sketching', 'Illustration', 'Watercolor', 'Oil Painting',
  'Acrylic Painting', 'Charcoal Art', 'Pastel Art', 'Ink Art', 'Calligraphy', 'Printmaking',
  'Etching', 'Woodcut', 'Mixed Media', 'Collage', 'Sculpture', 'Ceramics', 'Pottery', 'Clay Art',
  'Glass Art', 'Woodworking', 'Metalwork', 'Installation Art', 'Found Object Art', 'Assemblage',
  'Origami', 'Paper Art', 'Digital Painting', 'Digital Illustration', 'Vector Art', 'Pixel Art',
  'Concept Art', 'Matte Painting', 'Graphic Design', 'Logo Design', 'Web Design', 'UI/UX Design',
  'Motion Graphics', 'Animation (2D)', 'Animation (3D)', 'Video Art', 'GIF Art', 'Virtual Reality Art',
  'Augmented Reality Art', 'Game Art', '3D Modeling', 'AI Art', 'NFT Art', 'Photography',
  'Portrait Photography', 'Street Photography', 'Landscape Photography', 'Abstract Photography',
  'Film Photography', 'Cinematography', 'Video Editing', 'Documentary Art', 'Fashion Design',
  'Textile Art', 'Embroidery', 'Quilting', 'Weaving', 'Sewing', 'Knitting', 'Crochet',
  'Jewelry Design', 'Beadwork', 'Leathercraft', 'Costume Design', 'Clothing', 'Performance Art', 'Body Art',
  'Makeup Art', 'Drag Makeup', 'Dance Art', 'Spoken Word', 'Sound Art', 'Light Art', 'Kinetic Art',
  'Graffiti', 'Street Art', 'Tattoo Art', 'Henna', 'Sand Art', 'Mandala Art', 'Folk Art',
  'Indigenous Art', 'Religious Art', 'Mythological Art', 'Bookbinding', 'Zine Making',
  'Diorama', 'Toy Design', 'Stop Motion', 'Architecture', 'Interior Design', 'Industrial Design',
  'Caricature', 'Comic Art', 'Manga', 'Storyboarding', 'Martial Arts', 'Culinary Arts', 'Dance' 
];

export default function CategorySettingsScreen() {
  const [selected, setSelected] = useState<string[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const { colors } = useTheme();
  const router = useRouter();

  useEffect(() => {
    const loadCategories = async () => {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (!user || error) return;

      setUserId(user.id);

      const { data, error: fetchError } = await supabase
        .from('users')
        .select('categories')
        .eq('id', user.id)
        .single();

      if (!fetchError && data?.categories) {
        setSelected(data.categories);
      }
    };

    loadCategories();
  }, []);

  const saveCategories = async (updated: string[]) => {
    if (!userId) return;

    const { error } = await supabase
      .from('users')
      .update({ categories: updated })
      .eq('id', userId);

    if (error) {
      console.error('Failed to update categories:', error);
    } else {
      // Optional: feedback
      // Alert.alert('Saved', 'Your preferences were updated.');
    }
  };

  const toggleCategory = (category: string) => {
    const updated = selected.includes(category)
      ? selected.filter(c => c !== category)
      : [...selected, category];

    setSelected(updated);
    saveCategories(updated);
  };

  const showAll = () => {
    setSelected([]);
    saveCategories([]);
  };

  return (
    <View style={{ flex: 1, padding: 16, backgroundColor: colors.background }}>
      <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
        <Ionicons name="arrow-back" size={24} color={colors.text} />
        <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
      </TouchableOpacity>

      <Text style={[styles.title, { color: colors.text }]}>Select Your Art Interests</Text>

      <ScrollView style={{ marginTop: 12 }}>
        <TouchableOpacity
          onPress={showAll}
          style={[
            styles.categoryItem,
            {
              backgroundColor: selected.length === 0 ? colors.primary : colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={{
              color: selected.length === 0 ? '#fff' : colors.text,
              fontSize: 16,
            }}
          >
            Show All
          </Text>
        </TouchableOpacity>

        {ALL_CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            onPress={() => toggleCategory(cat)}
            style={[
              styles.categoryItem,
              {
                backgroundColor: selected.includes(cat) ? colors.primary : colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              style={{
                color: selected.includes(cat) ? '#fff' : colors.text,
                fontSize: 16,
              }}
            >
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  backText: {
    fontSize: 16,
    marginLeft: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  categoryItem: {
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 10,
  },
});
