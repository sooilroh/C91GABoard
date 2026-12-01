import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || '예기치 않은 오류가 발생했습니다.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('Uncaught application error:', error);
  }

  override render() {
    if (this.state.hasError) {
      let readableMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          readableMessage = `데이터베이스 처리 중 오류가 발생했습니다: ${parsed.error}`;
        }
      } catch {
        // non-JSON error
      }

      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-8">
            <div className="flex items-center gap-3 text-[var(--accent-red)] mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-semibold text-[var(--text-primary)]">
                화면을 불러오는 중 문제가 발생했습니다
              </h1>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-6 break-words">
              {readableMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent-green)] text-white text-sm font-medium hover:bg-[var(--accent-green-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              다시 불러오기
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
