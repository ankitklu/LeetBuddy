// Base URL of the LeetBuddy backend.
// Override per machine with PLASMO_PUBLIC_API_URL in track-it/.env (see .env.example).
export const API_BASE_URL = (
  process.env.PLASMO_PUBLIC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "")
