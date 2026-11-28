import React from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: "400px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "32px",
          background: "#faf9f5",
        }}>
          <div style={{
            background: "#ffffff",
            border: "1px solid #e5e7eb",
            borderRadius: "16px",
            padding: "36px",
            maxWidth: "520px",
            textAlign: "center",
            boxShadow: "0 10px 25px -5px rgba(0,0,0,0.05)",
          }}>
            <div style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "#fee2e2",
              color: "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
            }}>
              <AlertTriangle size={28} />
            </div>
            <h3 style={{ fontSize: "20px", fontWeight: "600", color: "#1b4332", marginBottom: "8px" }}>
              Something went wrong loading this view
            </h3>
            <p style={{ fontSize: "14px", color: "#4b5563", marginBottom: "24px", lineHeight: "1.5" }}>
              {this.state.error?.message || "An unexpected error occurred. Please refresh or return to the home screen."}
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button
                onClick={this.handleReset}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 18px",
                  background: "#1b4332",
                  color: "#ffffff",
                  borderRadius: "10px",
                  fontWeight: "500",
                  fontSize: "14px",
                  cursor: "pointer",
                  border: "none",
                }}
              >
                <RefreshCw size={16} /> Try Again
              </button>
              {this.props.onGoHome && (
                <button
                  onClick={this.props.onGoHome}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 18px",
                    background: "#f3f4f6",
                    color: "#374151",
                    borderRadius: "10px",
                    fontWeight: "500",
                    fontSize: "14px",
                    cursor: "pointer",
                    border: "none",
                  }}
                >
                  <Home size={16} /> Go Home
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
