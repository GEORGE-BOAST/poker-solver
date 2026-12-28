import { Component, type ReactNode } from 'react'
import { ErrorState } from '@/components/ui/states'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    return <ErrorState message={this.state.error.message} onRetry={() => location.reload()} />
  }
}
