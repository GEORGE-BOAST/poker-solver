import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { Suspense, useEffect, useRef, useState } from 'react'
import { IconButton } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Skeleton } from '@/components/ui/states'
import { signOut, useSession } from '@/lib/auth'
import { getConfig } from '@/lib/config'
import { ErrorBoundary } from './ErrorBoundary'
import { SignIn } from './SignIn'

const TABS = [
  { to: '/', label: 'Study' },
  { to: '/preflop', label: 'Preflop' },
  { to: '/trainer', label: 'Trainer' },
  { to: '/hands', label: 'My hands' },
  { to: '/progress', label: 'Progress' },
  { to: '/compare', label: 'Compare' },
] as const

function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme')
    return saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  return [dark, setDark] as const
}

/** The one app shell: a top bar that switches area, and the page under it. Pages draw no chrome. */
export function Shell() {
  const [dark, setDark] = useTheme()
  const session = useSession()
  const config = getConfig()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    nav.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [path])
  if (config.auth && !session) return <SignIn />
  const tabs = TABS.filter((t) => config.hands || t.to !== '/hands')
  const current = tabs.find((t) => t.to === path) ?? tabs[0]
  return (
    <div className="@container flex min-h-full flex-col">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-panel focus:p-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-border bg-panel">
        <div className="mx-auto flex h-touch max-w-page items-stretch gap-2 px-3">
          <span className="hidden items-center pr-3 font-semibold @compact:flex">Poker solver</span>
          <nav ref={nav} aria-label="Areas" className="scroll-fade flex min-w-0 flex-1 items-stretch">
            {tabs.map((t) => (
              <Link
                key={t.to}
                to={t.to}
                activeOptions={{ exact: true, includeSearch: false }}
                className="flex items-center border-b-2 border-transparent px-3 font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:border-accent aria-[current=page]:text-foreground"
              >
                {t.label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1">
            <IconButton label={dark ? 'Switch to light' : 'Switch to dark'} onClick={() => setDark(!dark)}>
              <Icon name={dark ? 'sun' : 'moon'} />
            </IconButton>
            {config.auth && (
              <IconButton label={`Sign out ${session?.email ?? ''}`.trim()} onClick={signOut}>
                <Icon name="signOut" />
              </IconButton>
            )}
          </div>
        </div>
      </header>
      <main id="content" className="mx-auto w-full max-w-page flex-1 p-3">
        <h1 className="sr-only">{current.label}</h1>
        <ErrorBoundary key={path}>
          <Suspense fallback={<Skeleton rows={6} />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  )
}
