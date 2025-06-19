import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CreateModal from '@/components/CreateModal';
import LiveStreamPlaceholder from '@/components/LiveStreamPlaceholder';

export default function Create() {
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'post' | 'story' | 'sell'>('post');
  const [showLive, setShowLive] = useState(false);

  const createOptions = [
    { id: 'post', title: 'Create Post', icon: 'image', description: 'Share your artwork' },
    { id: 'story', title: 'Add Reel', icon: 'play-circle', description: '24h temporary content' },
    { id: 'live', title: 'Go Live', icon: 'radio', description: 'Stream your art process' },
    { id: 'sell', title: 'List an Item', icon: 'storefront', description: 'List item for sale' }
  ];

  const handleOptionPress = (optionId: string) => {
    if (optionId === 'live') {
      setShowLive(true);
    } else {
      setModalType(optionId as 'post' | 'story' | 'sell');
      setModalVisible(true);
    }
  };

  if (showLive) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setShowLive(false)}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Go Live</Text>
        </View>
        <LiveStreamPlaceholder onStartLive={() => setShowLive(false)} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.content}>
        <View style={styles.header}>
          <Ionicons name="add-circle" size={32} color="#FF6B6B" />
          <Text style={styles.title}>Create Content</Text>
        </View>
        
        <View style={styles.optionsContainer}>
          {createOptions.map((option) => (
            <TouchableOpacity 
              key={option.id}
              style={styles.option}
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
                <Text style={styles.optionTitle}>
                  {option.title}
                </Text>
                <Text style={styles.optionDescription}>
                  {option.description}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      
      <CreateModal 
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        type={modalType}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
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
    color: '#fff',
    marginLeft: 15,
  },
  optionsContainer: {
    gap: 15,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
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
    color: '#fff',
    marginBottom: 5,
  },
  optionDescription: {
    fontSize: 14,
    color: '#999',
  },
});