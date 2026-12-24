import React, { StrictMode, Component } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// Prevent pywebview JavascriptException: Cannot read properties of undefined in Python worker threads
if (typeof window !== 'undefined') {
  const installPywebviewSafety = () => {
    try {
      if (window.pywebview) {
        if (!window.pywebview._returnValuesCallbacks) {
          window.pywebview._returnValuesCallbacks = {};
        }
        if (!window.pywebview._returnValuesCallbacks.__safeProxy) {
          const dummyFn = () => {};
          const orig = window.pywebview._returnValuesCallbacks;
          window.pywebview._returnValuesCallbacks = new Proxy(orig, {
            get(target, prop) {
              if (prop === '__safeProxy') return true;
              if (!(prop in target) || !target[prop]) {
                target[prop] = new Proxy({}, {
                  get(fnTarget, valId) {
                    return fnTarget[valId] || dummyFn;
                  }
                });
              }
              return target[prop];
            }
          });
        }
      }
    } catch (e) {
      console.warn('Failed to install pywebview safety proxy:', e);
    }
  };

  installPywebviewSafety();
  window.addEventListener('pywebviewready', installPywebviewSafety);
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled React Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          height: '100vh',
          width: '100vw',
          backgroundColor: '#151412',
          color: '#ECE9E4',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          fontFamily: 'Geist, system-ui, sans-serif',
          textAlign: 'center'
        }}>
          <div style={{
            maxWidth: '480px',
            backgroundColor: '#1C1B19',
            padding: '28px',
            borderRadius: '12px',
            border: '1px solid rgba(236, 233, 228, 0.12)',
            boxShadow: 'none'
          }}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '8px', color: '#F08A7E' }}>
              Something went wrong
            </h2>
            <p style={{ fontSize: '13px', color: '#B5B0A6', marginBottom: '20px', lineHeight: '1.5' }}>
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              style={{
                backgroundColor: '#D4F56A',
                color: '#151412',
                border: 'none',
                padding: '10px 20px',
                borderRadius: '6px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
