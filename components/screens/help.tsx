import React, { useEffect } from "react";
import { View, Button, Platform, Alert } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import * as Linking from "expo-linking";

// Foreground behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function getProjectId(): string | undefined {
  return (
    Constants.easConfig?.projectId ??
    (Constants.expoConfig as any)?.extra?.eas?.projectId ??
    (Constants.expoConfig as any)?.extra?.projectId
  );
}

export default function TestNotificationButton() {
  useEffect(() => {
    // Android notification channel (safe to keep)
    if (Platform.OS === "android") {
      Notifications.setNotificationChannelAsync("default", {
        name: "Default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      }).catch(() => {});
    }
  }, []);

  const getPushToken = async () => {
    try {
      if (!Device.isDevice) {
        Alert.alert("Physical device required", "Push tokens require a real phone.");
        return;
      }

      const perms = await Notifications.getPermissionsAsync();
      let status = perms.status;

      // If we can still ask, this is where the OS shows “Allow”
      if (status !== "granted" && perms.canAskAgain) {
        const req = await Notifications.requestPermissionsAsync();
        status = req.status;
      }

      // If denied / blocked, OS won’t show “Allow” anymore -> Settings
      if (status !== "granted") {
        Alert.alert(
          "Notifications are off",
          "Turn notifications on in Settings to generate a push token.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }

      const projectId = getProjectId();
      if (!projectId) {
        Alert.alert(
          "Missing projectId",
          "Couldn’t find your EAS projectId. Check expo-constants + your app config."
        );
        return;
      }

      const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;

      console.log("✅ EXPO PUSH TOKEN:", token);
      Alert.alert("Expo Push Token", token);
    } catch (e: any) {
      const msg = String(e?.message ?? e);

      // Don’t spam this as a modal—log it
      if (msg.includes("Default FirebaseApp is not initialized")) {
        console.log("[push] Firebase/FCM not ready:", msg);
        Alert.alert("Push token error", "FCM isn’t initializing in this build. Check Android Firebase config.");
        return;
      }

      console.log("[push] get token error:", msg);
      Alert.alert("Push token error", msg);
    }
  };

  return (
    <View style={{ margin: 20 }}>
      <Button title="Get Expo Push Token" onPress={getPushToken} />
    </View>
  );
}
