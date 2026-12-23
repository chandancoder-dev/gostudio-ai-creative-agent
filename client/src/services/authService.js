const API_BASE =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? "http://localhost:5000/api" : "/api");

export class UnauthorizedError extends Error {
  constructor(message = "Your session has expired. Please sign in again.") {
    super(message);
    this.name = "UnauthorizedError";
    this.status = 401;
  }
}

export async function checkSession() {
  const response = await fetch(`${API_BASE}/auth/me`, {
    method: "GET",
    credentials: "include",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { authenticated: false, user: null };
  }
  return {
    authenticated: Boolean(payload?.authenticated && payload?.user),
    user: payload?.user ?? null,
  };
}

export async function loginEvaluator({ username, password }) {
  let response;
  try {
    response = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error("Unable to sign in right now. Please try again.");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.authenticated) {
    if (response.status === 503) {
      throw new Error(
        "Sign-in is temporarily unavailable. Please contact the administrator.",
      );
    }
    if (response.status === 429) {
      throw new Error(
        "Too many sign-in attempts. Please wait a few minutes and try again.",
      );
    }
    if (response.status === 401) {
      throw new Error("Invalid username or password.");
    }
    if (response.status === 400) {
      throw new Error("Enter both username and password.");
    }
    throw new Error("Unable to sign in right now. Please try again.");
  }
  return payload.user;
}

export async function logoutEvaluator() {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Clear local session state even if network call fails.
  }
}
