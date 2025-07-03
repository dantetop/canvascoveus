import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Linking, StyleSheet, ActivityIndicator } from 'react-native';
import { supabase } from '@/lib/supabase';

interface SupportArtistModalProps {
  visible: boolean;
  onClose: () => void;
  userId: string;
}

export default function SupportArtistModal({ visible, onClose, userId }: SupportArtistModalProps) {
  const [paypalUrl, setPaypalUrl] = useState<string | null>(null);
  const [stripeUrl, setStripeUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (visible && userId) {
      fetchSupportLinks();
    }
  }, [visible, userId]);

  const fetchSupportLinks = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('artist_support_links')
      .select('paypal_url, stripe_url')
      .eq('user_id', userId)
      .single();

    if (data) {
      setPaypalUrl(data.paypal_url);
      setStripeUrl(data.stripe_url);
    }
    setLoading(false);
  };

  const openLink = (url: string) => {
    if (url) Linking.openURL(url);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.modalContent}>
          <Text style={styles.title}>Support this Artist</Text>

          {loading ? (
            <ActivityIndicator size="large" color="#000" />
          ) : (
            <>
              {paypalUrl && (
                <TouchableOpacity
                  style={styles.button}
                  onPress={() => openLink(paypalUrl)}>
                  <Text style={styles.buttonText}>PayPal</Text>
                </TouchableOpacity>
              )}

              {stripeUrl && (
                <TouchableOpacity
                  style={styles.button}
                  onPress={() => openLink(stripeUrl)}>
                  <Text style={styles.buttonText}>Stripe</Text>
                </TouchableOpacity>
              )}

              {!paypalUrl && !stripeUrl && (
                <Text style={styles.info}>This artist has not added any support links yet.</Text>
              )}
            </>
          )}

          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 24,
    width: '85%',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  button: {
    backgroundColor: '#0070f3',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 12,
  },
  buttonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 16,
  },
  closeButton: {
    marginTop: 20,
  },
  closeText: {
    color: '#333',
    fontSize: 14,
  },
  info: {
    marginTop: 10,
    color: '#666',
    textAlign: 'center',
  },
});
