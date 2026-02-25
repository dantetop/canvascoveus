import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';
import CreateModal from '@components/CreateModal';
import CreateCoveModal from '@components/CreateCoveModal'; // ✅ import your Cove modal
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import {  lazy, Suspense } from 'react';

const CreateLiveRoomModal = lazy(
  () => import('@components/CreateLiveRoomModal')
);

export default function Create() {
  const { colors } = useTheme();
  const router = useRouter();
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'post' | 'story' | 'sell'>('post');
  const [showLive, setShowLive] = useState(false);
  const [showCove, setShowCove] = useState(false); // ✅ state for cove modal

  const createOptions = [
    { id: 'post', title: 'Create Post', icon: 'image-outline', description: 'Share your artwork' },
    { id: 'story', title: 'Add a 24hr Reel', icon: 'play-circle-outline', description: '24h temporary content' },
    { id: 'live', title: 'Go Live!', icon: 'radio-outline', description: 'Stream your art process' },
    { id: 'current', title: 'Current Livestream', icon: 'return-down-forward', description: 'Return to your live stream' },
    { id: 'sell', title: 'List an Item', icon: 'storefront-outline', description: 'List item for sale' },
    { id: 'cove', title: 'Create a Cove', icon: 'people-outline', description: 'Create a group for you and others!' }, // ✅ new option
  ];

  const handleOptionPress = (optionId: string) => {
    if (optionId === 'live') {
      setShowLive(true);
    } else if (optionId === 'current') {
      (async () => {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('live_rooms')
          .select('room_name')
          .eq('host_id', user.id)
          .eq('is_active', true)
          .single();

        if (error) {
          console.error(error);
          alert('You are not currently live.');
          return;
        }

        if (data?.room_name) {
          router.push(`/host/${data.room_name}`);
        } else {
          alert('You are not currently live.');
        }
      })();
    } else if (optionId === 'cove') {
      setShowCove(true); // ✅ open Cove modal
    } else {
      setModalType(optionId as 'post' | 'story' | 'sell');
      setModalVisible(true);
    }
  };

  if (showLive) {
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => setShowLive(false)}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Go Live!</Text>
      </View>

      <Suspense fallback={null}>
        <CreateLiveRoomModal
          visible
          onClose={() => setShowLive(false)}
          onSessionCreated={() => setShowLive(false)}
        />
      </Suspense>
    </View>
  );
}

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView 
         style={styles.content}
          contentContainerStyle={{ paddingBottom: 40 }} // 👈 fix cut-off issue
         >
        <View style={styles.header}>
          <Ionicons name="create-outline" size={32} color="#FF6B6B" />
          <Text style={[styles.title, { color: colors.text }]}>Create Content</Text>
        </View>

        <View style={styles.optionsContainer}>
          {createOptions.map((option) => (
            <TouchableOpacity 
              key={option.id}
              style={[styles.option, { backgroundColor: colors.card }]}
              onPress={() => handleOptionPress(option.id)}
            >
              <View style={styles.optionIcon}>
                <Ionicons 
                  name={option.icon as any} 
                  size={32} 
                  color="#FF6B6B" 
                />
              </View>
              <View style={styles.optionText}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>{option.title}</Text>
                <Text style={styles.optionDescription}>{option.description}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Existing create modal */}
      <CreateModal 
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        type={modalType}
      />

      {/* ✅ New Cove modal */}
      <CreateCoveModal 
        visible={showCove}
        onClose={() => setShowCove(false)}
        onCoveCreated={() => setShowCove(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginLeft: 15,
  },
  optionsContainer: {
    gap: 15,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    padding: 20,
  },
  optionIcon: {
    marginRight: 20,
  },
  optionText: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 5,
  },
  optionDescription: {
    fontSize: 14,
    color: '#999',
  },
});
