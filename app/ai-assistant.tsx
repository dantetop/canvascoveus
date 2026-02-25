import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Animated,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
  FlatList,
} from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

type ChatMsg = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
};

export default function AIAssistant() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef<FlatList<ChatMsg>>(null);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(false);

  const STORAGE_KEY = 'canvas_ai_chat_history';

  // --- "AI typing" engine (letter-by-letter) ---
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fullTextRef = useRef<string>('');
  const cursorRef = useRef<number>(0);
  const assistantIdRef = useRef<string>('');

  // Tuning knobs (letters)
  const LETTERS_PER_TICK = 2;   // keep at 1 for individual letters
  const TICK_MS = 25;           // increase for slower typing (e.g. 60–120)

  const stopTyping = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    fullTextRef.current = '';
    cursorRef.current = 0;
    assistantIdRef.current = '';
  };

  const startTyping = (assistantId: string, fullText: string) => {
    stopTyping();

    assistantIdRef.current = assistantId;
    fullTextRef.current = fullText ?? '';
    cursorRef.current = 0;

    const tick = () => {
      const id = assistantIdRef.current;
      const full = fullTextRef.current;
      if (!id) return;

      cursorRef.current = Math.min(full.length, cursorRef.current + LETTERS_PER_TICK);
      const partial = full.slice(0, cursorRef.current);

      setMessages(prev =>
        prev.map(m => (m.id === id ? { ...m, content: partial } : m))
      );

      flatListRef.current?.scrollToEnd({ animated: false });

      if (cursorRef.current >= full.length) {
        stopTyping();
        return;
      }

      typingTimeoutRef.current = setTimeout(tick, TICK_MS);
    };

    typingTimeoutRef.current = setTimeout(tick, TICK_MS);
  };

  useEffect(() => {
    return () => stopTyping();
  }, []);

  // --- Load / Save chat history ---
  useEffect(() => {
    const loadMessages = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) setMessages(JSON.parse(stored));
      } catch {
        console.log('Failed to load chat history');
      }
    };
    loadMessages();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  }, [messages]);

  // --- Fade in ---
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const messageToSend = input.trim();
    setInput('');
    setLoading(true);

    // Create user + placeholder assistant messages *now*
    const userMsg: ChatMsg = { id: `u_${Date.now()}`, role: 'user', content: messageToSend };
    const assistantMsg: ChatMsg = { id: `a_${Date.now()}`, role: 'assistant', content: '' };

    setMessages(prev => [...prev, userMsg, assistantMsg]);

    try {
      const { data, error } = await supabase.functions.invoke('ai-engine', {
        body: { message: messageToSend },
      });

      if (error) throw error;

      const replyText: string = data?.reply || "Hmm... I didn't get a response.";

      // Type it into the placeholder bubble
      startTyping(assistantMsg.id, replyText);
    } catch (err) {
      // Fill placeholder with error (also typed for consistency)
      startTyping(assistantMsg.id, 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const clearChat = async () => {
    stopTyping();
    await AsyncStorage.removeItem(STORAGE_KEY);
    setMessages([]);
  };

  const renderMessage = ({ item }: { item: ChatMsg }) => {
    const isUser = item.role === 'user';

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onLongPress={async () => {
          await Clipboard.setStringAsync(item.content);
          Haptics.selectionAsync();
        }}
        style={[
          styles.messageContainer,
          {
            alignSelf: isUser ? 'flex-end' : 'flex-start',
            backgroundColor: isUser ? colors.primary : colors.card,
          },
        ]}
      >
        <Text style={{ color: isUser ? '#fff' : colors.text, fontSize: 15 }}>
          {item.content}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          opacity: fadeAnim,
        },
      ]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 90}
      >
        {/* Close */}
        <View
          style={{
            position: 'absolute',
            top: insets.top + 0,
            right: 18,
            zIndex: 10,
          }}
        >
          <TouchableOpacity
            onPress={() => {
              AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
              router.back();
            }}
            style={{ padding: 6 }}
          >
            <Ionicons name="close" size={26} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Hero */}
        <View
          style={{
            paddingTop: Platform.OS === 'ios' ? 80 : 0,
            alignItems: 'center',
          }}
        >
          <Text style={[styles.welcome, { color: colors.text }]}>
            Welcome to Canvas AI, your personal AI assistant! How can I help?
          </Text>

          <Image source={require('../assets/images/canvas-ai.png')} style={styles.logo} />
        </View>

        {/* Messages */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingVertical: 10 }}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {loading && (
          <Text style={{ color: colors.textSecondary, marginVertical: 6 }}>
            Canvas AI is thinking...
          </Text>
        )}

        {/* Input */}
        <View style={[styles.inputContainer, { borderColor: colors.border, marginBottom: 10 }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask me anything..."
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text }]}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
          />

          <TouchableOpacity onPress={sendMessage} disabled={loading}>
            <Text style={{ color: colors.primary, fontWeight: '600', opacity: loading ? 0.5 : 1 }}>
              Send
            </Text>
          </TouchableOpacity>
        </View>

        {/* Optional: clear chat (you can hook this to a button) */}
        {/* <TouchableOpacity onPress={clearChat}><Text>Clear</Text></TouchableOpacity> */}
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 18,
  },
  welcome: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 10,
  },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
  },
  messageContainer: {
    padding: 12,
    borderRadius: 18,
    marginVertical: 6,
    maxWidth: '80%',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
});