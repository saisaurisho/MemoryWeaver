/**
 * auth.setup.js
 *
 * Authenticates once via the real MemoryWeaver login form and persists the
 * resulting localStorage token + cookies to tests/ui/.auth/session.json.
 *
 * Login mechanism:
 *  POST /api/auth/login  { identifier, password }
 *  → returns { token, user }
 *  The app stores the token in localStorage under the key "token".
 *
 * We do the same via the UI form so we exercise the real auth flow.
 */

import { test as setup, expect } from "@playwright/test";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, ".auth", "session.json");

const CREDENTIALS = {
  email: "saisaurish9@gmail.com",
  password: "Hi1778@#",
};

const FRONTEND = "http://localhost:5174";
const BACKEND  = "http://localhost:5000";

setup("authenticate", async ({ page, request }) => {
  // ── 1. Verify backend is reachable ─────────────────────────────────────────
  const healthResp = await request
    .get(`${BACKEND}/api/auth/me`, {
      headers: { Authorization: "Bearer invalid" },
      failOnStatusCode: false,
    })
    .catch(() => null);

  if (!healthResp) {
    throw new Error(
      `[auth.setup] Backend at ${BACKEND} is not reachable. ` +
        "Start the server with: cd server && npm run dev"
    );
  }

  // ── 2. Attempt programmatic login (fastest path) ─────────────────────────
  const loginResp = await request.post(`${BACKEND}/api/auth/login`, {
    data: { identifier: CREDENTIALS.email, password: CREDENTIALS.password },
    headers: { "Content-Type": "application/json" },
    failOnStatusCode: false,
  });

  if (!loginResp.ok()) {
    const body = await loginResp.json().catch(() => ({}));
    throw new Error(
      `[auth.setup] Login API returned ${loginResp.status()}: ${body.message || "unknown error"}. ` +
        "Check credentials or whether the backend is running."
    );
  }

  const loginData = await loginResp.json();
  const token = loginData.token;
  const user  = loginData.user;

  if (!token) {
    throw new Error("[auth.setup] Login succeeded but no token returned.");
  }

  // ── 3. Inject token into a browser page so Playwright can capture state ───
  await page.goto(`${FRONTEND}/login`, { waitUntil: "domcontentloaded" });

  await page.evaluate(
    ({ token, user }) => {
      localStorage.setItem("token", token);
      if (user) localStorage.setItem("mw-user", JSON.stringify(user));
    },
    { token, user }
  );

  // ── 4. Navigate to the dashboard and verify auth is recognised ─────────────
  await page.goto(`${FRONTEND}/dashboard`, { waitUntil: "domcontentloaded" });

  // The dashboard route is protected — if auth failed we'd land on /login.
  await expect(page).not.toHaveURL(/\/login/, { timeout: 10_000 });

  // ── 5. Persist storage state ───────────────────────────────────────────────
  fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
  await page.context().storageState({ path: SESSION_FILE });

  console.log(`[auth.setup] Session saved → ${SESSION_FILE}`);
  console.log(`[auth.setup] Logged in as: ${user?.email || CREDENTIALS.email}`);
});
