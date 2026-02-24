import React from "react";

export default class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Unknown UI error"
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error("DueFlow UI crash:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-xl w-full rounded-xl border border-red-200 bg-red-50 p-4">
            <h1 className="text-lg font-semibold text-red-800">Something went wrong in the app UI.</h1>
            <p className="mt-2 text-sm text-red-700">
              Error: {this.state.errorMessage}
            </p>
            <p className="mt-3 text-sm text-red-700">
              Refresh the page. If this keeps showing, share this error text.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
