import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { GoogleLogo } from '@/components/GoogleLogo';
import { Scene } from '@/components/Scene';
import { StoryHeader } from '@/components/StoryHeader';
import { Card, Field, Notice, SectionTitle, TextLink } from '@/components/ui';
import {
  createAccountWithEmail,
  refreshClaims,
  isAppleSignInAvailable,
  resetPassword,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
} from '@/lib/auth';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';

type Busy = 'google' | 'apple' | 'email' | null;

/** Parent sign-in: Google, Sign in with Apple (iOS) or email/password. */
export default function SignIn() {
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [apple, setApple] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    isAppleSignInAvailable()
      .then(setApple)
      .catch(() => setApple(false));
  }, []);

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<boolean | void>) => {
    setBusy(kind);
    setError(null);
    setInfo(null);
    try {
      const result = await fn();
      if (result === false) return; // cancelled
      // Load claims before routing so index.tsx sees the signed-in user right away.
      await refreshClaims();
      // index.tsx routes to create-family (no family yet) or the parent tabs.
      router.replace('/');
    } catch (e: unknown) {
      recordError(e, `signIn.${kind}`);
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const emailValid = /.+@.+\..+/.test(email.trim());

  return (
    <Scene>
      <StoryHeader title="Parent sign-in" subtitle="Your account keeps your family safe. Kids never need an email." />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {info ? <Notice tone="ok">{info}</Notice> : null}

      <BigButton
        label="Continue with Google"
        iconNode={<GoogleLogo size={26} />}
        tone="parchment"
        busy={busy === 'google'}
        disabled={busy !== null}
        onPress={() => run('google', signInWithGoogle)}
      />
      {Platform.OS === 'ios' && apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={20}
          style={{ height: 56, opacity: busy !== null ? 0.5 : 1 }}
          onPress={() => {
            if (busy === null) run('apple', signInWithApple).catch(() => undefined);
          }}
        />
      ) : null}

      <Card>
        <SectionTitle>{creating ? 'Create an account with email' : 'Sign in with email'}</SectionTitle>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secure
          autoCapitalize="none"
          autoComplete={creating ? 'new-password' : 'password'}
        />
        <BigButton
          label={creating ? 'Create account' : 'Sign in'}
          tone="royal"
          busy={busy === 'email'}
          disabled={busy !== null || !emailValid || password.length < 6}
          onPress={() =>
            run('email', () => (creating ? createAccountWithEmail(email, password) : signInWithEmail(email, password)))
          }
        />
        <TextLink
          label={creating ? 'I already have an account' : 'New here? Create an account'}
          onPress={() => setCreating((c) => !c)}
        />
        {!creating ? (
          <TextLink
            label="Forgot password?"
            accessibilityLabel="Send a password reset email"
            onPress={() => {
              if (!emailValid) {
                setError('Type your email first, then tap Forgot password.');
                return;
              }
              resetPassword(email)
                .then(() => setInfo('Check your email for a reset link.'))
                .catch((e: unknown) => setError(friendlyError(e)));
            }}
          />
        ) : null}
      </Card>
    </Scene>
  );
}
