// Sign-in against the Cognito user pool, over its plain JSON API (no SDK).
// Accounts are invite-only: there is no sign-up here.
import { useSyncExternalStore } from 'react'
import { getConfig } from './config'

interface Session {
  email: string
  access: string
  refresh: string
  expires: number // ms since epoch
}
interface AuthResult {
  AccessToken: string
  RefreshToken?: string
  ExpiresIn: number
}
export type SignInStep = { done: true } | { done: false; challenge: 'new_password'; session: string }

// Keeps the project's old name: renaming it would sign everyone out.
const KEY = 'poker_study_session'
const listeners = new Set<() => void>()
let session: Session | null = read()

function read(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
function store(next: Session | null) {
  session = next
  if (next) localStorage.setItem(KEY, JSON.stringify(next))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

async function cognito<T>(action: string, body: object): Promise<T> {
  const { region } = getConfig().auth!
  const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? 'Sign-in failed')
  return data as T
}

function keep(email: string, r: AuthResult, refresh: string) {
  store({ email, access: r.AccessToken, refresh: r.RefreshToken ?? refresh, expires: Date.now() + r.ExpiresIn * 1000 })
}

export async function signIn(email: string, password: string): Promise<SignInStep> {
  const ClientId = getConfig().auth!.clientId
  const r = await cognito<{ AuthenticationResult?: AuthResult; ChallengeName?: string; Session?: string }>('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    ClientId,
    AuthParameters: { USERNAME: email, PASSWORD: password },
  })
  if (r.AuthenticationResult) {
    keep(email, r.AuthenticationResult, '')
    return { done: true }
  }
  if (r.ChallengeName === 'NEW_PASSWORD_REQUIRED' && r.Session) return { done: false, challenge: 'new_password', session: r.Session }
  throw new Error('This account needs a sign-in step the app does not support yet.')
}

/** First sign-in with the emailed temporary password: choose your own. */
export async function chooseNewPassword(email: string, password: string, challengeSession: string) {
  const r = await cognito<{ AuthenticationResult?: AuthResult }>('RespondToAuthChallenge', {
    ChallengeName: 'NEW_PASSWORD_REQUIRED',
    ClientId: getConfig().auth!.clientId,
    Session: challengeSession,
    ChallengeResponses: { USERNAME: email, NEW_PASSWORD: password },
  })
  if (!r.AuthenticationResult) throw new Error('Could not set the new password.')
  keep(email, r.AuthenticationResult, '')
}

export const requestReset = (email: string) =>
  cognito('ForgotPassword', { ClientId: getConfig().auth!.clientId, Username: email })

export const confirmReset = (email: string, code: string, password: string) =>
  cognito('ConfirmForgotPassword', { ClientId: getConfig().auth!.clientId, Username: email, ConfirmationCode: code, Password: password })

export function signOut() {
  store(null)
}

let refreshing: Promise<void> | null = null

/** A valid access token, renewed when it is close to running out. Null when signed out. */
export async function getToken(): Promise<string | null> {
  if (!session) return null
  if (session.expires - Date.now() < 60_000) {
    const { email, refresh } = session
    refreshing ??= cognito<{ AuthenticationResult: AuthResult }>('InitiateAuth', {
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: getConfig().auth!.clientId,
      AuthParameters: { REFRESH_TOKEN: refresh },
    })
      .then((r) => keep(email, r.AuthenticationResult, refresh))
      // Offline is not signed out: saved solutions can still be read. Only a refusal ends the session.
      .catch((e) => {
        if (!(e instanceof TypeError)) store(null)
      })
      .finally(() => (refreshing = null))
    await refreshing
  }
  return session?.access ?? null
}

export function useSession() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => session,
  )
}
