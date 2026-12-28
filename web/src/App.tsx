import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { ComparePage } from './features/compare/ComparePage'
import { HandsPage } from './features/hands/HandsPage'
import { ProgressPage } from './features/progress/ProgressPage'
import { StudyPage } from './features/study/StudyPage'
import { TrainerPage } from './features/trainer/TrainerPage'
import { Shell } from './shell/Shell'

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
})

export interface StudySearch {
  spot?: string
  board?: string
  path?: string
  hand?: string
  type?: string // hand type shown in the grid, e.g. "Top pair"
}
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined)

const rootRoute = createRootRoute({ component: Shell })
const studyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  // The view lives in the URL, so a position can be bookmarked or sent to a friend.
  validateSearch: (s: Record<string, unknown>): StudySearch => ({
    spot: text(s.spot),
    board: text(s.board),
    path: text(s.path),
    hand: text(s.hand),
    type: text(s.type),
  }),
  component: StudyPage,
})
const trainerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/trainer', component: TrainerPage })
const handsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/hands', component: HandsPage })
const progressRoute = createRoute({ getParentRoute: () => rootRoute, path: '/progress', component: ProgressPage })

const compareRoute = createRoute({ getParentRoute: () => rootRoute, path: '/compare', component: ComparePage })

const router = createRouter({
  routeTree: rootRoute.addChildren([studyRoute, trainerRoute, handsRoute, progressRoute, compareRoute]),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
