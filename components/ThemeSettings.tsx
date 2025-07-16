// components/ThemeSettings.tsx

import React, { useState, useEffect, createContext, useContext } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface ThemeContextType {
  isDarkMode: boolean;
  toggleTheme: () => void;
  colors: {
    secondaryText: ColorValue | undefined;
    background: string;
    surface: string;
    text: string;
    textSecondary: string;
    primary: string;
    border: string;
    card: string; // ✅ added card property to context type
  };
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = async () => {
    try {
      const savedTheme = await AsyncStorage.getItem('theme');
      if (savedTheme !== null) {
        setIsDarkMode(savedTheme === 'dark');
      }
    } catch (error) {
      console.error('Error loading theme:', error);
    }
  };

  const toggleTheme = async () => {
    try {
      const newTheme = !isDarkMode;
      setIsDarkMode(newTheme);
      await AsyncStorage.setItem('theme', newTheme ? 'dark' : 'light');
    } catch (error) {
      console.error('Error saving theme:', error);
    }
  };

  const colors = {
    background: isDarkMode ? '#000' : '#fff',
    surface: isDarkMode ? '#111' : '#f5f5f5',
    text: isDarkMode ? '#fff' : '#000',
    textSecondary: isDarkMode ? '#666' : '#999',
    primary: '#FF6B6B',
    border: isDarkMode ? '#333' : '#ddd',
    card: isDarkMode ? '#1a1a1a' : '#fff', // ✅ added card
  };

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleTheme, colors }}>
      {children}
    </ThemeContext.Provider>
  );
};

export default function ThemeSettings() {
  const { isDarkMode, toggleTheme, colors } = useTheme();

  const handleToggle = async () => {
    await toggleTheme();
    Alert.alert('Theme Changed', `Switched to ${!isDarkMode ? 'dark' : 'light'} mode`);
  };

  const themeOptions = [
    {
      id: 'dark',
      title: 'Dark Mode',
      subtitle: 'Dark theme for better viewing in low light',
      icon: 'moon',
      active: isDarkMode,
    },
    {
      id: 'light',
      title: 'Light Mode',
      subtitle: 'Light theme for daytime viewing',
      icon: 'sunny',
      active: !isDarkMode,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Theme Settings</Text>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>

        {themeOptions.map((option) => (
          <TouchableOpacity
            key={option.id}
            style={[
              styles.themeOption,
              { backgroundColor: colors.surface },
              option.active && styles.activeOption,
            ]}
            onPress={handleToggle}
          >
            <View style={styles.optionContent}>
              <View
                style={[
                  styles.iconContainer,
                  option.active && styles.activeIconContainer,
                ]}
              >
                <Ionicons
                  name={option.icon as any}
                  size={24}
                  color={option.active ? '#000' : colors.primary}
                />
              </View>
              <View style={styles.textContainer}>
                <Text
                  style={[
                    styles.optionTitle,
                    { color: colors.text },
                    option.active && styles.activeText,
                  ]}
                >
                  {option.title}
                </Text>
                <Text
                  style={[
                    styles.optionSubtitle,
                    { color: colors.textSecondary },
                    option.active && styles.activeSubtitle,
                  ]}
                >
                  {option.subtitle}
                </Text>
              </View>
              {option.active && (
                <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
              )}
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 30,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 15,
  },
  themeOption: {
    borderRadius: 12,
    marginBottom: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  activeOption: {
    borderColor: '#FF6B6B',
    backgroundColor: '#FF6B6B',
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  activeIconContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  textContainer: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  activeText: {
    color: '#000',
  },
  optionSubtitle: {
    fontSize: 14,
  },
  activeSubtitle: {
    color: '#333',
  },
});
