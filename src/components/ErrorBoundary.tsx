import React from 'react'
import { RotateCcw, AlertTriangle } from 'lucide-react'

interface ErrorBoundaryState {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected audio engine error',
    }
  }

  componentDidCatch(error: Error) {
    console.error('[KOLA // TONE] Caught UI error:', error)
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="hardware-chassis flex min-h-screen items-center justify-center p-6 text-[#F5F0E8]">
          <div className="hardware-panel flex max-w-md flex-col items-center gap-4 rounded-2xl p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FF4D2E]/20 text-[#FF4D2E]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold tracking-wide uppercase">
                AUDIO ENGINE RECOVERED
              </h2>
              <p className="font-mono-tech mt-1 text-xs text-[#9C9489]">
                {this.state.message}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={this.handleRecover}
                className="flex items-center gap-1.5 rounded-xl bg-[#2CEAA3] px-4 py-2 text-xs font-extrabold text-[#11100F] hover:bg-[#49f3b4]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> RESUME STUDIO
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl bg-[#2B2825] px-4 py-2 text-xs font-bold text-[#F5F0E8] hover:bg-[#3A3531]"
              >
                RELOAD
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
