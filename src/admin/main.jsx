import React from "react";
import { createRoot } from "react-dom/client";
import Admin from "./Admin.jsx";
import { configured } from "../lib/supa.js";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {configured
      ? <Admin />
      : <div style={{ fontFamily: "system-ui, sans-serif", padding: 32 }}>Not connected to the database yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel and redeploy.</div>}
  </React.StrictMode>
);
