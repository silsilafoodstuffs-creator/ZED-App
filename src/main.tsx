import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { isSupabaseConfigured } from "./supabase";
import "./index.css";

// Isolated, read-only demo session. No Supabase URL/key is configured in this preview.
if (!isSupabaseConfigured) {
  sessionStorage.setItem("zed-company-id", "preview-company");
  sessionStorage.setItem("zed-user-id", "preview-user");
  sessionStorage.setItem("zed-user-name", "معاينة زد");
  sessionStorage.setItem("zed-member-role", "admin");
  sessionStorage.setItem("zed-is-platform-admin", "true");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
