import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Something went wrong while loading this page.'
    };
  }

  componentDidCatch(error: Error) {
    console.error('App render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#fcfbf9] text-stone-900 flex items-center justify-center p-6 font-sans">
          <div className="max-w-sm w-full text-center space-y-4 bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
            <h1 className="text-lg font-bold text-stone-950">Unable to display this page</h1>
            <p className="text-xs text-stone-500 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '';
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-lg bg-stone-950 text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
            >
              Return to Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
