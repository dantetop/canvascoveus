import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';

type ReportConversationModalProps = {
  visible: boolean;
  onClose: () => void;
  conversationId: string;
  reportedUserId: string; // the other person in the chat
  onSubmitted?: () => void; // optional callback to refresh UI / show toast
};

const REPORT_REASONS = [
  'Spam',
  'Harassment / bullying',
  'Hate / abusive content',
  'Scam / fraud',
  'Sexual content',
  'Violence / threats',
  'Other',
] as const;

type Reason = (typeof REPORT_REASONS)[number];

export default function ReportConversationModal({
  visible,
  onClose,
  conversationId,
  reportedUserId,
  onSubmitted,
}: ReportConversationModalProps) {
  const [selectedReasons, setSelectedReasons] = useState<Reason[]>([]);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) {
      // reset when closed
      setSelectedReasons([]);
      setDescription('');
      setSubmitting(false);
    }
  }, [visible]);

  const canSubmit = useMemo(() => {
    return selectedReasons.length > 0 && !submitting;
  }, [selectedReasons.length, submitting]);

  const toggleReason = (reason: Reason) => {
    setSelectedReasons((prev) =>
      prev.includes(reason)
        ? prev.filter((r) => r !== reason)
        : [...prev, reason]
    );
  };

  const handleSubmit = async () => {
    if (!selectedReasons.length) {
      Alert.alert('Select a reason', 'Please choose at least one reason.');
      return;
    }

    setSubmitting(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error(authError?.message || 'Unable to find current user.');
      }

      const payload = {
        reporter_id: user.id,
        reported_user_id: reportedUserId,
        conversation_id: conversationId,
        // Recommended column type: text[] in Postgres
        reasons: selectedReasons,
        // Optional text field
        description: description.trim() || null,
        // Recommended default in DB: 'open'
        status: 'open',
      };

      const { data, error } = await supabase
  .from('conversation_reports')
  .insert(payload)
  .select('id, report_ref')
  .single();

if (error) throw error;

Alert.alert(
  'Report submitted',
  `Thanks. Your report was submitted.\nReport ID: ${data?.report_ref ?? data?.id}`
);

onSubmitted?.();
onClose();
    } catch (err: any) {
      Alert.alert('Report failed', err?.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.sheetWrap, { paddingBottom: Platform.OS === 'android' ? 75 : 0 }]}
      >
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Report this user</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={24} color="#111827" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Tell us what happened in this conversation.
          </Text>

          <ScrollView
            style={styles.content}
            contentContainerStyle={{ paddingBottom: 18 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionLabel}>What do you want to report?</Text>

            {REPORT_REASONS.map((reason) => {
              const checked = selectedReasons.includes(reason);
              return (
                <TouchableOpacity
                  key={reason}
                  style={styles.reasonRow}
                  onPress={() => toggleReason(reason)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={checked ? '#2563EB' : '#6B7280'}
                    style={{ marginRight: 10 }}
                  />
                  <Text style={styles.reasonText}>{reason}</Text>
                </TouchableOpacity>
              );
            })}

            <Text style={[styles.sectionLabel, { marginTop: 18 }]}>
              Description (optional)
            </Text>

            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Add details (optional)..."
              placeholderTextColor="#9CA3AF"
              multiline
              maxLength={600}
              style={styles.input}
              textAlignVertical="top"
            />

            <Text style={styles.counter}>{description.length}/600</Text>

            <TouchableOpacity
              style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={!canSubmit}
              activeOpacity={0.9}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="flag-outline" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.submitText}>Submit Report</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '82%',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 10,
    fontSize: 13,
    color: '#6B7280',
  },
  content: {
    flexGrow: 0,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  reasonText: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
  },
  input: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#F9FAFB',
  },
  counter: {
    marginTop: 6,
    textAlign: 'right',
    color: '#6B7280',
    fontSize: 12,
  },
  submitBtn: {
    marginTop: 14,
    backgroundColor: '#DC2626',
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  submitBtnDisabled: {
    opacity: 0.55,
  },
  submitText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
});