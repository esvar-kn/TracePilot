import { Component } from 'react'

// Keeps an unexpected render error from leaving a blank page.
export class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('TracePilot render failed:', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <main className="wrap">
      <section className="panel status" role="alert">
        Something went wrong while displaying the dashboard.
        <button onClick={() => window.location.reload()}>Reload</button>
      </section>
    </main>
  }
}
