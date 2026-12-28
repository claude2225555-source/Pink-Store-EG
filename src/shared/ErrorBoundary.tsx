import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; title?: string },
  State
> {
  constructor(props: { children: React.ReactNode; title?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) friendly = parsed.error;
      } catch {
        // Keep raw message if not structured JSON
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FBF8F8] px-6 py-16 text-[#1F181A]">
          <div className="max-w-md w-full bg-white border border-[#E8E0E2] p-8 text-center">
            <h1 className="text-xl font-semibold mb-2">
              {this.props.title || 'Something went wrong'}
            </h1>
            <p className="text-sm text-[#5E5055] mb-6 leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#B8456E] text-white text-sm font-medium hover:bg-[#9C355A] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
