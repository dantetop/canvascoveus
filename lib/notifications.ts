// lib/notifications.ts
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { supabase } from 'lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// These channel IDs must match what your Edge Function sends in `channelId`.
// - "default" + "calls" are your legacy channels.
// - cc_* are used when the user changes sound/vibration preferences.
const ANDROID_CHANNELS = {
  DEFAULT: 'default',
  CALLS: 'calls',
  SOUND_VIBRATE: 'cc_sound_vibrate',
  SOUND_ONLY: 'cc_sound_only',
  VIBRATE_ONLY: 'cc_vibrate_only',
  SILENT: 'cc_silent',
} as const;

export async function ensureAndroidNotificationChannels() {
  if (Platform.OS !== 'android') return;

  // Legacy default channel
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.DEFAULT, {
    name: 'default',
    importance: Notifications.AndroidImportance.MAX,
  });

  // Calls channel
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.CALLS, {
    name: 'Calls',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 500, 500, 500],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });

  // Preference-based channels
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.SOUND_VIBRATE, {
    name: 'Canvas Cove (Sound + Vibration)',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
  });

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.SOUND_ONLY, {
    name: 'Canvas Cove (Sound only)',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0],
  });

  // Some OS versions may still play a sound depending on user-level settings.
  // Using sound: null is the best-effort way to make a channel silent.
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.VIBRATE_ONLY, {
    name: 'Canvas Cove (Vibration only)',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    sound: null,
  });

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.SILENT, {
    name: 'Canvas Cove (Silent)',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0],
    sound: null,
  });
}

function getProjectId(): string | undefined {
  return (
    (Constants as any)?.easConfig?.projectId ??
    (Constants as any)?.expoConfig?.extra?.eas?.projectId ??
    (Constants as any)?.expoConfig?.extra?.projectId
  );
}

export async function registerForPushNotifications(userId?: string) {
  try {
    // ✅ HARD GUARD: prevents /users?id=eq.undefined forever
    let uid = (userId ?? "").trim();
    if (!uid || uid === "undefined" || uid === "null") {
      const { data: { user } } = await supabase.auth.getUser();
      uid = (user?.id ?? "").trim();
    }

    if (!uid) {
      console.log("[push] missing userId — skip saving token");
      return null;
    }

    if (!Device.isDevice) {
      console.log("[push] physical device required");
      return null;
    }

    await ensureAndroidNotificationChannels();

    const perms = await Notifications.getPermissionsAsync();
    let status = perms.status;

    if (status !== "granted" && perms.canAskAgain) {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }

    if (status !== "granted") {
      console.log("[push] permission not granted:", status, "canAskAgain:", perms.canAskAgain);
      return null;
    }

    const projectId = getProjectId();
    if (!projectId) {
      console.log("[push] missing EAS projectId");
      return null;
    }

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    console.log("[push] EXPO PUSH TOKEN:", token);

    const { error } = await supabase
      .from("users")
      .update({ expo_push_token: token })
      .eq("id", uid);

    if (error) console.log("[push] save token error:", error.message);

    return token;
  } catch (e: any) {
    const msg = String(e?.message ?? e);

    if (msg.includes("Default FirebaseApp is not initialized")) {
      console.log("[push] Firebase not ready:", msg);
      return null;
    }

    console.log("[push] register error:", msg);
    return null;
  }
}