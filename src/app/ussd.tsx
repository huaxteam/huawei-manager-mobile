import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n';
import { useAuthStore } from '@/stores/auth.store';
import { ModemService } from '@/services/modem.service';
import { AnimatedScreen, MeshGradientBackground, BouncingDots } from '@/components';
import { PageHeader } from '@/components/settings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const POLL_INTERVAL_MS = 2000;
const MAX_POLLS = 15;

export default function UssdScreen() {
  const { colors, typography, isDark } = useTheme();
  const { t } = useTranslation();
  const { credentials } = useAuthStore();
  const insets = useSafeAreaInsets();

  const [modemService, setModemService] = useState<ModemService | null>(null);
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    if (credentials?.modemIp) {
      setModemService(new ModemService(credentials.modemIp));
    }
    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [credentials]);

  const stopPolling = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (isMountedRef.current) {
      setWaiting(false);
    }
  };

  const handleSend = async () => {
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError(t('ussd.enterCode'));
      return;
    }
    if (!trimmedCode.startsWith('*') || !trimmedCode.endsWith('#')) {
      setError(t('ussd.invalidCode'));
      return;
    }
    if (!modemService) {
      setError(t('ussd.notSupported'));
      return;
    }

    setError('');
    setReply('');
    setSending(true);
    setWaiting(true);

    try {
      await modemService.sendUssd(trimmedCode);
      if (!isMountedRef.current) return;
      setSending(false);

      let polls = 0;
      pollTimerRef.current = setInterval(async () => {
        polls += 1;
        try {
          const status = await modemService.getUssdStatus();
          if (!isMountedRef.current) return;
          if (status.content) {
            stopPolling();
            setReply(status.content);
            return;
          }
        } catch (pollError) {
          console.error('Error polling USSD status:', pollError);
          if (!isMountedRef.current) return;
          stopPolling();
          setError(t('ussd.notSupported'));
          return;
        }
        if (polls >= MAX_POLLS) {
          stopPolling();
          if (isMountedRef.current) {
            setError(t('ussd.noReply'));
          }
        }
      }, POLL_INTERVAL_MS);
    } catch (sendError) {
      console.error('Error sending USSD:', sendError);
      if (!isMountedRef.current) return;
      stopPolling();
      setSending(false);
      setError(t('ussd.notSupported'));
    }
  };

  const busy = sending || waiting;

  return (
    <AnimatedScreen noAnimation>
      <MeshGradientBackground>
        <PageHeader title={t('ussd.title')} showBackButton />
        <ScrollView
          style={styles.container}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 110 + (insets.bottom > 0 ? insets.bottom : 16),
            paddingTop: 8,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[typography.body, { color: colors.textSecondary, marginBottom: 16 }]}>
            {t('ussd.subtitle')}
          </Text>

          <Text
            style={[
              typography.subheadline,
              { color: colors.text, fontWeight: '600', marginBottom: 8 },
            ]}
          >
            {t('ussd.codeLabel')}
          </Text>
          <View
            style={[
              styles.inputRow,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <MaterialIcons name="dialpad" size={20} color={colors.primary} />
            <TextInput
              style={[styles.input, { color: colors.text }]}
              placeholder={t('ussd.codePlaceholder')}
              placeholderTextColor={colors.textSecondary}
              value={code}
              onChangeText={setCode}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="phone-pad"
              editable={!busy}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />
            {code.length > 0 && !busy && (
              <TouchableOpacity onPress={() => setCode('')}>
                <MaterialIcons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
          <Text
            style={[
              typography.caption1,
              { color: colors.textSecondary, marginTop: 8, marginBottom: 16 },
            ]}
          >
            {t('ussd.hint')}
          </Text>

          <TouchableOpacity
            style={[
              styles.sendButton,
              {
                backgroundColor: busy ? colors.textSecondary : colors.primary,
                opacity: busy ? 0.7 : 1,
              },
            ]}
            onPress={handleSend}
            disabled={busy}
            activeOpacity={0.7}
          >
            {busy ? (
              <BouncingDots size="small" color="#FFF" />
            ) : (
              <MaterialIcons name="send" size={20} color="#FFF" />
            )}
            <Text style={[typography.body, { color: '#FFF', fontWeight: '700', marginLeft: 8 }]}>
              {sending ? t('ussd.sending') : t('ussd.send')}
            </Text>
          </TouchableOpacity>

          {waiting && (
            <View style={[styles.statusRow, { marginTop: 24 }]}>
              <BouncingDots size="small" color={colors.primary} />
              <Text style={[typography.body, { color: colors.textSecondary, marginLeft: 8 }]}>
                {t('ussd.waiting')}
              </Text>
            </View>
          )}

          {error !== '' && (
            <View
              style={[
                styles.messageCard,
                {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : 'rgba(239, 68, 68, 0.08)',
                  borderColor: 'rgba(239, 68, 68, 0.25)',
                },
              ]}
            >
              <MaterialIcons name="error-outline" size={20} color={colors.error} />
              <Text style={[typography.body, { color: colors.text, marginLeft: 8, flex: 1 }]}>
                {error}
              </Text>
            </View>
          )}

          {reply !== '' && (
            <View style={{ marginTop: 24 }}>
              <Text
                style={[
                  typography.subheadline,
                  { color: colors.text, fontWeight: '600', marginBottom: 8 },
                ]}
              >
                {t('ussd.reply')}
              </Text>
              <View
                style={[
                  styles.messageCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[typography.body, { color: colors.text, flex: 1 }]}>{reply}</Text>
              </View>
            </View>
          )}
        </ScrollView>
      </MeshGradientBackground>
    </AnimatedScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
  },
  sendButton: {
    flexDirection: 'row',
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
  },
});
