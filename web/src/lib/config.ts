// One build runs everywhere; /config.json says where it is running.
export interface AppConfig {
  auth: { region: string; clientId: string } | null // null: no sign-in (running on your own computer)
  hands: boolean // whether hand import is available here
}

let config: AppConfig = { auth: null, hands: true }

export async function loadConfig() {
  try {
    const res = await fetch('/config.json', { cache: 'no-store' })
    if (res.ok && res.headers.get('content-type')?.includes('json')) config = await res.json()
  } catch {
    // keep the local defaults
  }
}

export const getConfig = () => config
