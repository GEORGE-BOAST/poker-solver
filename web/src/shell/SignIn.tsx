import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { Alert } from '@/components/ui/states'
import { chooseNewPassword, confirmReset, requestReset, signIn } from '@/lib/auth'

type Mode = 'sign_in' | 'new_password' | 'reset_code'

export function SignIn() {
  const [mode, setMode] = useState<Mode>('sign_in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // Accounts are stored in lower case, and a pasted password often carries a stray space.
  const who = email.trim().toLowerCase()
  const secret = password.trim()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    void run(async () => {
      if (mode === 'sign_in') {
        const step = await signIn(who, secret)
        if (!step.done) {
          setChallenge(step.session)
          setPassword('')
          setMode('new_password')
          setNote('First sign-in: choose your own password.')
        }
      } else if (mode === 'new_password') {
        await chooseNewPassword(who, secret, challenge)
      } else {
        await confirmReset(who, code.trim(), secret)
        setMode('sign_in')
        setPassword('')
        setNote('Password changed. Sign in with the new one.')
      }
    })
  }

  const forgot = () =>
    busy
      ? Promise.resolve()
      : run(async () => {
      if (!who) throw new Error('Enter your email first.')
      await requestReset(who)
      setMode('reset_code')
      setPassword('')
      setNote('If that email has an account that has signed in before, a code is on its way. Enter it with a new password. If you have never signed in, no code is sent: go back and use the temporary password from your invite email.')
    })

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={submit} className="panel-surface w-full max-w-form space-y-4 p-6">
        <div>
          <h1 className="text-kpi font-semibold">Poker solver</h1>
          <p className="mt-1 text-muted-foreground">Invite only. Ask whoever sent you the link for an account.</p>
        </div>
        {note && <Alert>{note}</Alert>}
        <Field label="Email">
          <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={mode !== 'sign_in'} tall />
        </Field>
        {mode === 'reset_code' && (
          <Field label="Code from the email">
            <Input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} tall />
          </Field>
        )}
        <Field label={mode === 'sign_in' ? 'Password' : 'New password, at least 10 characters'}>
          <Input type="password" autoComplete={mode === 'sign_in' ? 'current-password' : 'new-password'} required minLength={mode === 'sign_in' ? 1 : 10} value={password} onChange={(e) => setPassword(e.target.value)} tall />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" variant="primary" size="touch" aria-disabled={busy} className="w-full">
          {busy ? 'Working…' : mode === 'sign_in' ? 'Sign in' : 'Save password'}
        </Button>
        {mode === 'sign_in' && (
          <Button variant="ghost" onClick={() => void forgot()} className="w-full">
            Forgot password
          </Button>
        )}
        {mode === 'reset_code' && (
          <Button variant="ghost" onClick={() => { setMode('sign_in'); setPassword(''); setCode(''); setNote(''); setError('') }} className="w-full">
            Back to sign in
          </Button>
        )}
      </form>
    </div>
  )
}
