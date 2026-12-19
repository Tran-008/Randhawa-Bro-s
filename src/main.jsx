import React from "react";
import { createRoot } from "react-dom/client";
import Root from "./Root.jsx";
import { configured } from "./lib/supa.js";

function Fallback({ message }) {
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: 32, maxWidth: 640, margin: "40px auto", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 22 }}>Randhawa Bro's Inventory Manager</h1>
      <p>{message}</p>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) return <Fallback message={`Something went wrong: ${String(this.state.err.message || this.state.err)}`} />;
    return this.props.children;
  }
}

const rootEl = document.getElementById("root");
createRoot(rootEl).render(
  <ErrorBoundary>
    {configured
      ? <Root />
      : <Fallback message="The site is not connected to its database yet. In Vercel, add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY under Environment Variables, then redeploy (Deployments → Redeploy). These are read at build time, so a redeploy is required." />}
  </ErrorBoundary>
);
