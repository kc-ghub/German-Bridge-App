import React, { useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';

import { useLanguage } from '../../i18n/LanguageContext';

export default function MemberAuthCard({
  onSignIn,
  onSignUp,
  onForgotPassword,
  onResendVerification,
  loading = false,
  heading,
  subheading,
  initialMode = 'signin',
  compact = false,
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayNickname, setDisplayNickname] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const emailRef = useRef(null);
  const passwordRef = useRef(null);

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

  const isTabs = mode === 'signin' || mode === 'signup';
  const showTitle = !isTabs || Boolean(heading);
  const pwTooShort = mode === 'signup' && password.length > 0 && password.length < 6;

  const canSubmit = mode === 'verify_pending' || mode === 'forgot'
    ? Boolean(email.trim())
    : mode === 'signup'
      ? Boolean(displayNickname.trim()) && Boolean(email.trim()) && password.length >= 6
      : Boolean(email.trim()) && Boolean(password);

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      {isTabs ? (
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

      {showTitle ? (
        <Text style={styles.title}>{heading || t(`auth.title.${mode}`)}</Text>
      ) : null}
      {subheading && mode === 'signin' ? <Text style={styles.subtitle}>{subheading}</Text> : null}

      {mode === 'signup' ? (
        <View>
          <Text style={styles.label}>{t('auth.label.nickname')}</Text>
          <TextInput
            style={styles.input}
            value={displayNickname}
            onChangeText={setDisplayNickname}
            placeholder={t('auth.placeholder.nickname')}
            placeholderTextColor="#94a3b8"
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            editable={!busy}
          />
        </View>
      ) : null}

      <Text style={styles.label}>{t('auth.label.email')}</Text>
      <TextInput
        ref={emailRef}
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder={t('auth.placeholder.email')}
        placeholderTextColor="#94a3b8"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType={isTabs ? 'next' : 'done'}
        onSubmitEditing={() => {
          if (isTabs) passwordRef.current?.focus();
          else if (canSubmit && !busy) submit();
        }}
        editable={!busy}
      />

      {isTabs ? (
        <View>
          <Text style={styles.label}>
            {mode === 'signup' ? t('auth.label.passwordMin') : t('auth.label.password')}
          </Text>
          <View style={styles.passwordWrap}>
            <TextInput
              ref={passwordRef}
              style={[styles.input, styles.passwordInput]}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
              secureTextEntry={!showPassword}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              textContentType={mode === 'signup' ? 'newPassword' : 'password'}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (canSubmit && !busy) submit();
              }}
              editable={!busy}
            />
            <TouchableOpacity
              style={styles.passwordToggle}
              onPress={() => setShowPassword((v) => !v)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.passwordToggleText}>
                {showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              </Text>
            </TouchableOpacity>
          </View>
          {pwTooShort ? (
            <Text style={styles.fieldHint}>{t('auth.passwordMinHint')}</Text>
          ) : null}
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <TouchableOpacity
        style={[styles.primary, (!canSubmit || busy) && styles.primaryDisabled]}
        onPress={submit}
        disabled={!canSubmit || busy}
      >
        {busy ? (
          <View style={styles.busyRow}>
            <ActivityIndicator size="small" color="#ffffff" />
            <Text style={styles.primaryText}>{t('auth.busy')}</Text>
          </View>
        ) : (
          <Text style={styles.primaryText}>{t(`auth.action.${mode}`)}</Text>
        )}
      </TouchableOpacity>

      {mode !== 'signup' ? (
        <View style={styles.links}>
          {mode === 'signin' ? (
            <TouchableOpacity onPress={() => switchMode('forgot')}>
              <Text style={styles.link}>{t('auth.link.forgot')}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => switchMode('signin')}>
              <Text style={styles.link}>{t('auth.link.back')}</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      <Text style={styles.hint}>{t('auth.hint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 4,
  },
  cardCompact: {
    marginTop: 4,
    padding: 0,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#e0f2fe',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
    padding: 4,
    marginBottom: 8,
  },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 9 },
  tabActive: { backgroundColor: '#0284c7' },
  tabText: { color: '#0369a1', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#ffffff' },
  title: { color: '#0f172a', fontSize: 16, fontWeight: '800', marginTop: 4, marginBottom: 4, textAlign: 'center' },
  subtitle: { color: '#475569', fontSize: 12, textAlign: 'center', marginBottom: 6 },
  label: {
    color: '#334155',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#f0f9ff',
    color: '#0f172a',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#bae6fd',
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
  },
  passwordWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 58,
  },
  passwordToggle: {
    position: 'absolute',
    right: 12,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  passwordToggleText: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '700',
  },
  fieldHint: {
    color: '#d97706',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  error: {
    color: '#b91c1c',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  notice: {
    color: '#15803d',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  primary: {
    backgroundColor: '#f97316',
    borderRadius: 12,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#c2410c',
  },
  primaryDisabled: { opacity: 0.5 },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryText: { color: '#ffffff', fontWeight: '800', fontSize: 15 },
  links: { alignItems: 'center', marginTop: 12 },
  link: { color: '#0284c7', fontSize: 12, fontWeight: '700' },
  hint: { color: '#475569', fontSize: 11, marginTop: 12, textAlign: 'center', lineHeight: 16 },
});
