import { useEffect, useMemo, useState } from 'react';
import { supabase } from 'lib/supabase';

type GiftTypeRow = { id: string; emoji: string; label: string; coin_cost: number };

export type LiveGiftRow = {
  id: string;
  room_name: string;
  sender_id: string;
  gift_type_id: string;
  qty: number;
  created_at: string;
};

export function useLiveGifts(roomName: string | undefined) {
  const [giftTypes, setGiftTypes] = useState<GiftTypeRow[]>([]);
  const [events, setEvents] = useState<(LiveGiftRow & { gift?: GiftTypeRow })[]>([]);

  const giftMap = useMemo(() => {
    const m = new Map<string, GiftTypeRow>();
    giftTypes.forEach((g) => m.set(g.id, g));
    return m;
  }, [giftTypes]);

  useEffect(() => {
    let mounted = true;

    (async () => {
      const { data } = await supabase
        .from('gift_types')
        .select('id,emoji,label,coin_cost')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (mounted) setGiftTypes((data as any) ?? []);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!roomName) return;

    // optional: fetch last few gifts so new joiners see recent ones
    (async () => {
      const { data } = await supabase
        .from('live_gifts')
        .select('id,room_name,sender_id,gift_type_id,qty,created_at')
        .eq('room_name', roomName)
        .order('created_at', { ascending: false })
        .limit(25);

      const rows = ((data as any) ?? []).reverse();
      setEvents(rows.map((r: LiveGiftRow) => ({ ...r, gift: giftMap.get(r.gift_type_id) })));
    })();

    const channel = supabase
      .channel(`live_gifts:${roomName}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'live_gifts',
          filter: `room_name=eq.${roomName}`,
        },
        (payload) => {
          const r = payload.new as LiveGiftRow;
          setEvents((prev) => [...prev, { ...r, gift: giftMap.get(r.gift_type_id) }]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomName, giftMap]);

  return { giftTypes, giftEvents: events };
}
