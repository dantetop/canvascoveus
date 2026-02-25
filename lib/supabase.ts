import { createClient } from "@supabase/supabase-js";
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// Supabase credentials
const supabaseUrl = "https://vbgeyjtjfxvajhscqazh.supabase.co";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// SSR-safe check (Expo Router web does a Node render where window is undefined)
const isBrowser = typeof window !== "undefined";

// Minimal in-memory storage for SSR (prevents window access)
const memoryStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: async (key: string) => (key in store ? store[key] : null),
    setItem: async (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: async (key: string) => {
      delete store[key];
    },
  };
})();

// Web storage (browser only)
const webStorage = {
  getItem: async (key: string) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  },
  removeItem: async (key: string) => {
    try {
      window.localStorage.removeItem(key);
    } catch {}
  },
};

// Pick storage per platform + environment
const storage =
  Platform.OS === "web"
    ? isBrowser
      ? webStorage
      : memoryStorage // SSR render
    : AsyncStorage;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage,

    // ✅ During SSR, don't attempt persistence/refresh/url detection
    persistSession: Platform.OS === "web" ? isBrowser : true,
    autoRefreshToken: Platform.OS === "web" ? isBrowser : true,
    detectSessionInUrl: Platform.OS === "web" ? isBrowser : false,

    flowType: "pkce",
  },
});