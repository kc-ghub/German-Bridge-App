import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

import { useLanguage } from '../../i18n/LanguageContext';

export default function MemberAuthCard({
  onSignIn,
  onSignUp,
  onForgotPassword,
  onResendVerification,
  loading = false,
  heading,
  subheading,
  compact = false,
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayNickname, setDisplayNickname] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const busy = loading || submitting;

  const switchMode = (nextMode) => {
    setError('');
    setNotice('');
    setMode(nextMode);
  };

  const submit = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await onSignIn(email, password);
        if (res?.ok) {
          setPassword('');
        } else {
          setError(res?.error || t('auth.error.signin'));
        }
        return;
      }

      if (mode === 'signup') {
        const res = await onSignUp(email, password, displayNickname);
        if (res?.ok) {
          setPassword('');
        } else if (res?.needsVerification) {
          setMode('verify_pending');
          setNotice(t('auth.notice.verifySent'));
        } else {
          setError(res?.error || t('auth.error.registration'));
        }
        return;
      }

      if (mode === 'forgot') {
        const res = await onForgotPassword(email);
        if (res?.ok) setNotice(res.message || t('auth.notice.resetSent'));
        else setError(res?.error || t('auth.error.reset'));
        return;
      }

      if (mode === 'verify_pending') {
        const res = await onResendVerification(email);
        if (res?.ok) setNotice(res.message || t('auth.notice.resent'));
        else setError(res?.error || t('auth.error.resend'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = mode === 'verify_pending'
    ? Boolean(email.trim())
    : Boolean(email.trim()) && (mode === 'forgot' || Boolean(password));

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      {(mode === 'signin' || mode === 'signup') ? (
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, mode === 'signin' && styles.tabActive]}
            onPress={() => switchMode('signin')}
          >
            <Text style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}>
              {t('auth.action.signin')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, mode === 'signup' && styles.tabActive]}
            onPress={() => switchMode('signup')}
          >
            <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
              {t('auth.action.signup')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Text style={styles.title}>{heading || t(`auth.title.${mode}`)}</Text>
      {subheading && mode === 'signin' ? <Text style={styles.subtitle}>{subheading}</Text> : null}

      {mode === 'signup' ? (
        <View>
          <Text style={styles.label}>{t('auth.label.nickname')}</Text>
          <TextInput
            style={styles.input}
            value={displayNickname}
            onChangeText={setDisplayNickname}
            placeholder={t('auth.placeholder.nickname')}
            placeholderTextColor="#6b7280"
            autoCapitalize="words"
            editable={!busy}
          />
        </View>
      ) : null}

      <Text style={styles.label}>{t('auth.label.email')}</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder={t('auth.placeholder.email')}
        placeholderTextColor="#6b7280"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        editable={!busy}
      />

      {mode === 'signin' || mode === 'signup' ? (
        <View>
          <Text style={styles.label}>
            {mode === 'signup' ? t('auth.label.passwordMin') : t('auth.label.password')}
          </Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor="#6b7280"
            secureTextEntry
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            textContentType={mode === 'signup' ? 'newPassword' : 'password'}
            returnKeyType="done"
            onSubmitEditing={submit}
            editable={!busy}
          />
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <TouchableOpacity
        style={[styles.primary, (!canSubmit || busy) && styles.primaryDisabled]}
        onPress={submit}
        disabled={!canSubmit || busy}
      >
        <Text style={styles.primaryText}>{busy ? t('auth.busy') : t(`auth.action.${mode}`)}</Text>
      </TouchableOpacity>

      <View style={styles.links}>
        {mode === 'signin' ? (
          <TouchableOpacity onPress={() => switchMode('forgot')}>
            <Text style={styles.link}>{t('auth.link.forgot')}</Text>
          </TouchableOpacity>
        ) : mode === 'signup' ? (
          <Text style={styles.switchHint}>{t('auth.hint')}</Text>
        ) : (
          <TouchableOpacity onPress={() => switchMode('signin')}>
            <Text style={styles.link}>{t('auth.link.back')}</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.hint}>{t('auth.hint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardCompact: { marginTop: 10, padding: 14, borderColor: '#3b4252' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#2563eb' },
  tabText: { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#ffffff' },
  title: { color: '#ffffff', fontSize: 16, fontWeight: '800', marginBottom: 4, textAlign: 'center' },
  subtitle: { color: '#9ca3af', fontSize: 12, textAlign: 'center', marginBottom: 8 },
  label: {
    color: '#cbd5e1', fontSize: 11, fontWeight: '800',
    letterSpacing: 0.3, textTransform: 'uppercase',
    marginBottom: 6, marginTop: 12,
  },
  input: {
    backgroundColor: '#111827',
    color: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
  },
  error: {
    color: '#fecaca', backgroundColor: '#450a0a', borderRadius: 8,
    padding: 8, fontSize: 12, fontWeight: '600', marginTop: 10, textAlign: 'center',
  },
  notice: {
    color: '#a7f3d0', backgroundColor: '#052e16', borderRadius: 8,
    padding: 8, fontSize: 12, fontWeight: '600', marginTop: 10, textAlign: 'center',
  },
  primary: {
    backgroundColor: '#3b82f6',
    borderRadius: 10,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#93c5fd',
  },
  primaryDisabled: { opacity: 0.5 },
  primaryText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  links: { alignItems: 'center', marginTop: 12 },
  link: { color: '#60a5fa', fontSize: 12, fontWeight: '600' },
  switchHint: { color: '#64748b', fontSize: 11, textAlign: 'center', lineHeight: 16 },
  hint: { color: '#6b7280', fontSize: 10.5, marginTop: 12, textAlign: 'center', lineHeight: 15 },
});
