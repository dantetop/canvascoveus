import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const VERSION = "notify-v_inapp_always-2026-02-21";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-notify-secret",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const NOTIFY_SECRET = Deno.env.get("NOTIFY_SECRET") || "";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

type NotifyType =
  | "like"
  | "comment"
  | "reply"
  | "follow"
  | "follow_request"
  | "message"
  | "call_incoming"
  | "call_missed"
  | "livestream"
  | "story"
  | "marketing"
  | string;

type NotifyBody = {
  type: NotifyType;
  sender_id?: string | null;

  recipient_id?: string | null;
  recipient_ids?: string[] | null;

  title?: string | null;
  message: string;

  artwork_id?: string | null;
  data?: Record<string, any> | null;

  story_id?: string | null;

  event_key?: string | null;
};

// These toggles ONLY affect PUSH (not in-app)
const typeToSettingKey: Record<string, string> = {
  like: "likes",
  comment: "comments",
  reply: "comments",
  follow: "follows",
  follow_request: "follows",
  message: "messages",
  marketing: "marketing",
  call_incoming: "calls",
  call_missed: "calls",
  livestream: "livestreams",
  story: "stories",
};

function json(res: unknown, status = 200) {
  return new Response(JSON.stringify(res), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getPref(prefs: any, key: string): boolean | undefined {
  if (!prefs || typeof prefs !== "object") return undefined;
  const v = prefs[key];
  return typeof v === "boolean" ? v : undefined;
}

function allowPushMaster(prefs: any): boolean {
  // ✅ Only this master switch disables pushes
  return getPref(prefs, "pushNotifications") !== false;
}

function allowPushType(prefs: any, type: string): boolean {
  const key = typeToSettingKey[type];
  if (!key) return true; // unknown type => allow
  return getPref(prefs, key) !== false;
}

function pickAndroidChannelId(prefs: any): string {
  // Back-compat: default channel unless user changed sound/vibration prefs
  const sound = getPref(prefs, "soundEnabled");
  const vibrate = getPref(prefs, "vibrationEnabled");

  const soundIsDefault = sound === undefined || sound === true;
  const vibrateIsDefault = vibrate === undefined || vibrate === true;
  if (soundIsDefault && vibrateIsDefault) return "default";

  const s = sound !== false;
  const v = vibrate !== false;
  if (s && v) return "cc_sound_vibrate";
  if (s && !v) return "cc_sound_only";
  if (!s && v) return "cc_vibrate_only";
  return "cc_silent";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);

  console.log(`[notify] ${VERSION}`);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  try {
    const secretHeader = req.headers.get("x-notify-secret") ?? "";
    const authHeader = req.headers.get("authorization") ?? "";

    const body = (await req.json()) as NotifyBody;

    const type = String(body.type || "generic");
    const sender_id = body.sender_id ?? null;
    const message = body.message;

    if (!message) return json({ ok: false, error: "Missing message" }, 400);

    const recipients: string[] = body.recipient_id
      ? [body.recipient_id]
      : Array.isArray(body.recipient_ids)
      ? body.recipient_ids
      : [];

    if (recipients.length === 0) {
      return json({ ok: false, error: "Missing recipient_id or recipient_ids" }, 400);
    }

    // Optional user-auth (internal calls should use x-notify-secret)
    if (NOTIFY_SECRET && secretHeader !== NOTIFY_SECRET) {
      if (!ANON_KEY) return json({ ok: false, error: "Server missing ANON key" }, 500);

      const authed = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
      });

      const { data: u, error: uErr } = await authed.auth.getUser();
      if (uErr || !u?.user) return json({ ok: false, error: "Unauthorized" }, 401);

      if (sender_id && sender_id !== u.user.id) {
        return json({ ok: false, error: "sender_id mismatch" }, 403);
      }
    }

    // Don’t notify yourself
    const cleanRecipients = recipients.filter((rid) => rid && rid !== sender_id);
    if (cleanRecipients.length === 0) return json({ ok: true, pushed: 0, note: "self-only" });

    // Sender username (nice title)
    let senderUsername: string | null = null;
    if (sender_id) {
      const { data: s } = await admin
        .from("users")
        .select("username")
        .eq("id", sender_id)
        .maybeSingle();
      senderUsername = (s as any)?.username ?? null;
    }

    const effectiveMessage =
  type === "story"
    ? `${senderUsername ?? "Someone"} posted a new story`
    : message;

    // Fetch recipient tokens + prefs from users
    const { data: userRows, error: uErr } = await admin
      .from("users")
      .select("id, expo_push_token, notification_settings")
      .in("id", cleanRecipients);

    if (uErr) return json({ ok: false, error: uErr.message }, 500);

    const tokenByUser = new Map<string, string>();
    const prefsByUser = new Map<string, any>();

    (userRows ?? []).forEach((r: any) => {
      if (!r?.id) return;
      if (r?.expo_push_token) tokenByUser.set(r.id, r.expo_push_token);
      prefsByUser.set(r.id, r?.notification_settings ?? {});
    });

    const expoPayloads: any[] = [];
    let inserted = 0;

    for (const rid of cleanRecipients) {
      // ✅ ALWAYS insert the in-app notification (no settings can stop it)
      const perRecipientEventKey =
        body.event_key && cleanRecipients.length > 1 ? `${body.event_key}:${rid}` : body.event_key;

      if (perRecipientEventKey) {
        const { error } = await admin.from("notifications").upsert(
          {
            recipient_id: rid,
            sender_id,
            type,
            message: effectiveMessage,
            artwork_id: body.artwork_id ?? null,
            story_id: body.story_id ?? null,
            seen: false,
            event_key: perRecipientEventKey,
          },
          { onConflict: "event_key", ignoreDuplicates: true }
        );
        if (!error) inserted++;
      } else {
        const { error } = await admin.from("notifications").insert({
          recipient_id: rid,
          sender_id,
          type,
          message: effectiveMessage,
          artwork_id: body.artwork_id ?? null,
          story_id: body.story_id ?? null,
          seen: false,
        });
        if (!error) inserted++;
      }

      // ✅ Now decide push ONLY
      const prefs = prefsByUser.get(rid) ?? {};

      if (!allowPushMaster(prefs)) continue;          // master push toggle
      if (!allowPushType(prefs, type)) continue;      // type push toggle (push only)

      const token = tokenByUser.get(rid);
      if (!token) continue;

      const title =
        body.title ??
        (type === "message"
          ? senderUsername ?? "New message"
          : type === "call_incoming"
          ? "Incoming call"
          : type === "call_missed"
          ? "Missed call"
          : type === "livestream"
          ? "Live now"
          : type === "story"
          ? "New Story"
          : "Canvas Cove");

      const soundEnabled = getPref(prefs, "soundEnabled") !== false;

      expoPayloads.push({
        to: token,
        ...(soundEnabled ? { sound: "default" } : {}),
        priority: type === "call_incoming" ? "high" : "default",
        channelId: type === "call_incoming" ? "calls" : pickAndroidChannelId(prefs),
        title,
        body: effectiveMessage,
        data: {
          type,
          sender_id,
          recipient_id: rid,
          artwork_id: body.artwork_id ?? null,
          story_id: body.story_id ?? null,
          ...(body.data || {}),
        },
      });
    }

    let expoResponse: any = null;

    if (expoPayloads.length > 0) {
      const expoRes = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(expoPayloads),
      });

      expoResponse = await expoRes
        .json()
        .catch(async () => ({ raw: await expoRes.text(), httpStatus: expoRes.status }));

      console.log("Expo push HTTP:", expoRes.status);
      console.log("Expo push response:", JSON.stringify(expoResponse));
    } else {
      console.log("No Expo payloads (no tokens or push disabled).");
    }

    console.log("[notify] inserted:", inserted, "pushed:", expoPayloads.length);

    return json({ ok: true, inserted, pushed: expoPayloads.length, expo: expoResponse });
  } catch (err: any) {
    console.error("send_notification error:", err);
    return json({ ok: false, error: err?.message || String(err) }, 500);
  }
});