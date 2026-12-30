import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/db';
import { Banner, Button, FieldCard, Screen, TextField } from '../ui';

/** Sign in or create an account (Supabase mode only). */
export default function Auth({ onStorage }: { onStorage: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    if (!email || password.length < 8) {
      setMessage({ tone: 'error', text: !email ? 'Add your email.' : 'Use at least 8 characters for the password.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (error) setMessage({ tone: 'error', text: error.message });
    else if (mode === 'signup' && !data.session) setMessage({ tone: 'info', text: 'Check your email to confirm the account, then sign in.' });
  }

  const signIn = mode === 'signin';
  return (
    <main className="app">
      <Screen
        center
        hero={
          <>
            <h1 className="wordmark">Vehicle Log</h1>
            <p className="hero-sub">{signIn ? 'Sign in to sync your vehicles.' : 'Create an account to sync your vehicles.'}</p>
          </>
        }
      >
        <form noValidate className="stack" onSubmit={submit}>
          <FieldCard footer={signIn ? undefined : 'At least 8 characters.'}>
            <TextField stack label="Email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" enterKeyHint="next" placeholder="you@example.com" />
            <TextField stack label="Password" name="password" type="password" autoComplete={signIn ? 'current-password' : 'new-password'} enterKeyHint="go" placeholder="Password" />
          </FieldCard>
          {message && <Banner tone={message.tone}>{message.text}</Banner>}
          <Button type="submit" size="large" fullWidth loading={busy}>
            {signIn ? 'Sign in' : 'Create account'}
          </Button>
          <div className="links">
            <Button
              variant="tertiary"
              onClick={() => {
                setMode(signIn ? 'signup' : 'signin');
                setMessage(null);
              }}
            >
              {signIn ? 'Create an account' : 'I have an account'}
            </Button>
            <Button variant="tertiary" onClick={onStorage}>
              Change storage
            </Button>
          </div>
        </form>
      </Screen>
    </main>
  );
}
