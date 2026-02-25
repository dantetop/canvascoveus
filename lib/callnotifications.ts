// lib/callnotifications.ts
import * as Notifications from "expo-notifications";
import type { NotificationResponse } from "expo-notifications";

type RouterLike = {
  push: (href: any) => void;
  replace?: (href: any) => void;
};

let lastHandledCallId: string | null = null;

function extractCallId(data: any): string | null {
  const raw = data?.call_id ?? data?.callId ?? data?.callID ?? null;
  return raw ? String(raw) : null;
}

function isIncomingCall(data: any): boolean {
  // Prefer explicit type, but also allow call_id alone
  const t = String(data?.type ?? "");
  if (t === "call_incoming") return true;

  // If you ever send call_id without type, still treat it as a call
  return !!extractCallId(data);
}

/**
 * Call this inside your existing Notifications tap listener and your initial "last notification" check.
 * Returns true if it routed to /call/[call_id].
 */
export function handleCallNotificationResponse(
  response: NotificationResponse | null | undefined,
  router: RouterLike
): boolean {
  const data: any = response?.notification?.request?.content?.data ?? {};
  if (!isIncomingCall(data)) return false;

  const callId = extractCallId(data);
  if (!callId) return false;

  // prevent double-routing (last response + tap listener can both fire)
  if (lastHandledCallId === callId) return true;
  lastHandledCallId = callId;

  router.push(`/call/${callId}`);
  return true;
}
