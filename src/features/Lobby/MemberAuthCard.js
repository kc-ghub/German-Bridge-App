import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

const TITLES = {
  signin: 'Member Sign In',
  signup: 'Create Member Account',
  forgot: 'Reset Password',
  verify_pending: 'Verify Your Email',
};

const ACTIONS = {
  signin: 'Sign In',
  signup: 'Create Account',
  forgot: 'Send Reset Link',
  verify_pending: 'Resend Confirmation',
};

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
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayNickname, setDisplayNickname] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const busy = loading || submitting;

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
          setError(res?.error || 'Sign-in failed.');
        }
        return;
      }

      if (mode === 'signup') {
        const res = await onSignUp(email, password, displayNickname);
        if (res?.ok) {
          setPassword('');
        } else if (res?.needsVerification) {
          setMode('verify_pending');
          setNotice("Check your inbox and click the confirmation link. Once confirmed, tap 'Back to sign in' and log in.");
        } else {
          setError(res?.error || 'Registration failed.');
        }
        return;
      }

      if (mode === 'forgot') {
        const res = await onForgotPassword(email);
        if (res?.ok) setNotice(res.message || 'Reset link sent.');
        else setError(res?.error || 'Could not send reset link.');
        return;
      }

      if (mode === 'verify_pending') {
        const res = await onResendVerification(email);
        if (res?.ok) setNotice(res.message || 'Confirmation email resent.');
        else setError(res?.error || 'Could not resend confirmation.');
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
      <Text style={styles.title}>{heading || TITLES[mode]}</Text>
      {subheading && mode === 'signin' ? <Text style={styles.subtitle}>{subheading}</Text> : null}

      {mode === 'signup' ? (
        <View>
          <Text style={styles.label}>Display Nickname</Text>
          <TextInput
            style={styles.input}
            value={displayNickname}
            onChangeText={setDisplayNickname}
            placeholder="Your name at the table"
            placeholderTextColor="#6b7280"
            autoCapitalize="words"
            editable={!busy}
          />
        </View>
      ) : null}

      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="your@email.com"
        placeholderTextColor="#6b7280"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />

      {mode === 'signin' || mode === 'signup' ? (
        <View>
          <Text style={styles.label}>Password{mode === 'signup' ? ' (min 6 chars)' : ''}</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor="#6b7280"
            secureTextEntry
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
        <Text style={styles.primaryText}>{busy ? 'Please wait…' : ACTIONS[mode]}</Text>
      </TouchableOpacity>

      <View style={styles.links}>
        {mode === 'signin' ? (
          <View style={styles.linksRow}>
            <TouchableOpacity onPress={() => { setError(''); setNotice(''); setMode('forgot'); }}>
              <Text style={styles.link}>Forgot password?</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setError(''); setNotice(''); setMode('signup'); }}>
              <Text style={styles.link}>Create account</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity onPress={() => { setError(''); setNotice(''); setMode('signin'); }}>
            <Text style={styles.link}>← Back to sign in</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.hint}>
        Members can host tables and save games. Guests can keep playing without an account.
      </Text>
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
  cardCompact: { marginTop: 12, padding: 12 },
  title: { color: '#ffffff', fontSize: 16, fontWeight: '800', marginBottom: 4, textAlign: 'center' },
  subtitle: { color: '#9ca3af', fontSize: 12, textAlign: 'center', marginBottom: 8 },
  label: { color: '#e2e8f0', fontSize: 12, fontWeight: '600', marginBottom: 4, marginTop: 10 },
  input: {
    backgroundColor: '#1e293b',
    color: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  error: { color: '#f87171', fontSize: 12, fontWeight: '600', marginTop: 10, textAlign: 'center' },
  notice: { color: '#34d399', fontSize: 12, fontWeight: '600', marginTop: 10, textAlign: 'center' },
  primary: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#60a5fa',
  },
  primaryDisabled: { opacity: 0.5 },
  primaryText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, gap: 10 },
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', gap: 10 },
  link: { color: '#60a5fa', fontSize: 12, fontWeight: '600' },
  hint: { color: '#6b7280', fontSize: 10.5, marginTop: 12, textAlign: 'center', lineHeight: 15 },
});
