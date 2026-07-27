const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// Get auth token from localStorage
export const getToken = () => localStorage.getItem("token");

// Set auth token in localStorage
export const setToken = (token) => {
  if (token) {
    localStorage.setItem("token", token);
  } else {
    localStorage.removeItem("token");
  }
};

// Check if user is authenticated
export const isAuthenticated = () => !!getToken();

// Helper to handle fetch responses and parse errors
async function handleResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMsg = data.message || "An unexpected error occurred.";
    throw new Error(errorMsg);
  }
  return data;
}

// Auth API endpoints
export const authAPI = {
  // Login user
  login: async (email, password) => {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });
    const data = await handleResponse(response);
    if (data.token) {
      setToken(data.token);
    }
    return data;
  },

  // Register user
  signup: async (name, email, password) => {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await handleResponse(response);
    if (data.token) {
      setToken(data.token);
    }
    return data;
  },

  // Get current user profile
  getProfile: async () => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return handleResponse(response);
  },

  // Google login
  googleLogin: async (name, email) => {
    const response = await fetch(`${API_URL}/auth/google`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, email }),
    });
    const data = await handleResponse(response);
    if (data.token) {
      setToken(data.token);
    }
    return data;
  },

  // Delete user account
  deleteAccount: async () => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/delete`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await handleResponse(response);
    setToken(null);
    return data;
  },

  // Setup 2FA
  setup2fa: async () => {
    const token = getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch(`${API_URL}/auth/2fa/setup`, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json"
      }
    });
    return handleResponse(response);
  },

  // Logout user
  logout: () => {
    setToken(null);
  },
};
