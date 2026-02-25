import { useEffect } from "react";
import { supabase } from "lib/supabase";
import { useRouter } from "expo-router";

export const useIncomingCallListener = (userId: string) => {
  const router = useRouter();

  useEffect(() => {
    const subscription = supabase
      .from(`calls:receiver_id=eq.${userId}`)
      .on("INSERT", (payload) => {
        const call = payload.new;
        if (call.status === "ringing") {
          router.push({
            pathname: "/calls/call",
            params: { mode: "incoming", callId: call.id },
          });
        }
      })
      .subscribe();

    return () => supabase.removeSubscription(subscription);
  }, [userId]);
};
