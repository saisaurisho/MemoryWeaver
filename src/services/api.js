export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// Get auth token from localStorage
export const getToken = () => localStorage.getItem("token");

// Set auth token in localStorage
export const setToken = (token) => {
  if (token) {
    localStorage.setItem("token", token);
  } else {
    localStorage.removeItem("token");
    localStorage.removeItem("mw-user");
  }
};

// Check if user is authenticated
export const isAuthenticated = () => !!getToken();

// Helper to get logged in user's ID from JWT
export const getCurrentUserId = () => {
  try {
    const token = getToken();
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const payload = JSON.parse(atob(parts[1]));
    return payload.id || payload._id || payload.userId || null;
  } catch {
    return null;
  }
};

// Helper to handle fetch responses and parse errors
export async function handleResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      const url = response.url || "";
      const isPublicAuth = url.includes("/auth/login") || url.includes("/auth/register");
      if (!isPublicAuth && getToken()) {
        window.dispatchEvent(new CustomEvent("mw-session-expired", { detail: { status: 401 } }));
      }
    }

    let errorMsg = data.message || "An unexpected error occurred.";
    if (/mongo|mongoose|cast to objectid|econnrefused|celery|traceback|syntaxerror/i.test(errorMsg)) {
      errorMsg = "Something went wrong. Please try again.";
    }

    const error = new Error(errorMsg);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

// Users API endpoints
export const usersAPI = {
  search: async (q) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/users/search?q=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  getProfile: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/users/${id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};

// Auth API endpoints
export const authAPI = {
  // Login user — identifier accepts email or username
  login: async (identifier, password) => {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ identifier, password }),
    });
    const data = await handleResponse(response);
    if (data.token) {
      setToken(data.token);
    }
    if (data.user) {
      localStorage.setItem("mw-user", JSON.stringify(data.user));
    }
    window.dispatchEvent(new Event("mw-auth-changed"));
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
    if (data.user) {
      localStorage.setItem("mw-user", JSON.stringify(data.user));
    }
    window.dispatchEvent(new Event("mw-auth-changed"));
    return data;
  },

  // Get current user profile
  getProfile: async () => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/me?t=${Date.now()}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Cache-Control": "no-cache",
        "Pragma": "no-cache"
      },
    });
    const data = await handleResponse(response);
    if (data && data.user) {
      localStorage.setItem("mw-user", JSON.stringify(data.user));
    }
    return data;
  },

  // Google login
  googleLogin: async (credential) => {
    const response = await fetch(`${API_URL}/auth/google`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ credential }),
    });
    const data = await handleResponse(response);
    if (data.token) {
      setToken(data.token);
    }
    if (data.user) {
      localStorage.setItem("mw-user", JSON.stringify(data.user));
    }
    window.dispatchEvent(new Event("mw-auth-changed"));
    return data;
  },

  // Complete Profile
  completeProfile: async (payload) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/complete-profile`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await handleResponse(response);
    if (data && data.user) {
      localStorage.setItem("mw-user", JSON.stringify(data.user));
      window.dispatchEvent(new Event("mw-auth-changed"));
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
    window.dispatchEvent(new Event("mw-auth-changed"));
    return data;
  },

  // Logout user
  logout: () => {
    setToken(null);
    window.dispatchEvent(new Event("mw-auth-changed"));
  },

  // Get user statistics
  getStatistics: async (memSpaceId) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const url = memSpaceId 
      ? `${API_URL}/auth/statistics?memSpaceId=${memSpaceId}`
      : `${API_URL}/auth/statistics`;
    
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return handleResponse(response);
  },

  // Get recent memories
  getRecentMemories: async (memSpaceId, limit = 5) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const url = memSpaceId 
      ? `${API_URL}/auth/recent-memories?memSpaceId=${memSpaceId}&limit=${limit}`
      : `${API_URL}/auth/recent-memories?limit=${limit}`;
    
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return handleResponse(response);
  },

  // Get MemSpace overview
  getMemSpaceOverview: async () => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/memspace-overview`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return handleResponse(response);
  },

  // Update user profile (name, email)
  updateProfile: async (data) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
    const result = await handleResponse(response);
    if (result && result.user) {
      localStorage.setItem("mw-user", JSON.stringify(result.user));
      window.dispatchEvent(new Event("mw-auth-changed"));
    }
    return result;
  },

  // Change password
  changePassword: async (currentPassword, newPassword) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/password`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return handleResponse(response);
  },

  // Update avatar
  updateAvatar: async (profilePicture) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const response = await fetch(`${API_URL}/auth/avatar`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ profilePicture }),
    });
    const result = await handleResponse(response);
    if (result && result.user) {
      localStorage.setItem("mw-user", JSON.stringify(result.user));
      window.dispatchEvent(new Event("mw-auth-changed"));
    }
    return result;
  },

  // Upload avatar
  uploadAvatar: async (file) => {
    const token = getToken();
    if (!token) throw new Error("No token found");

    const formData = new FormData();
    formData.append("avatar", file);

    const response = await fetch(`${API_URL}/auth/avatar/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });
    const result = await handleResponse(response);
    if (result && result.user) {
      localStorage.setItem("mw-user", JSON.stringify(result.user));
      window.dispatchEvent(new Event("mw-auth-changed"));
    }
    return result;
  },
};

export const memoriesAPI = {
  list: async (memSpaceId, userId = null) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }
    const userQuery = userId ? `&userId=${encodeURIComponent(userId)}` : "";
    const url = `${API_URL}/memories?memSpaceId=${memSpaceId}${userQuery}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  get: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  create: async (data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    return handleResponse(response);
  },

  update: async (id, data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    return handleResponse(response);
  },

  delete: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },


  deleteMedia: async (id, mediaId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}/media/${mediaId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  addMedia: async (id, files, sourceInfo = null) => {
    const token = getToken();
    const formData = new FormData();
    for (const f of files) {
      formData.append("media", f);
    }
    if (sourceInfo?.source) formData.append("documentSource", sourceInfo.source);
    if (sourceInfo?.externalFileId) formData.append("documentSourceId", sourceInfo.externalFileId);
    const response = await fetch(`${API_URL}/memories/${id}/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    });
    return handleResponse(response);
  },

  getRestrictions: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}/restrictions`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  updateRestrictions: async (id, restrictedUsers) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}/restrictions`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ restrictedUsers })
    });
    return handleResponse(response);
  },

  getAIMetadata: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}/ai-metadata`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  markViewed: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memories/${id}/viewed`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};

export const memspacesAPI = {
  list: async (userId = null) => {
    const token = getToken();
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    const response = await fetch(`${API_URL}/memspaces${query}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  create: async (data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memspaces`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    return handleResponse(response);
  },

  update: async (id, data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memspaces/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    return handleResponse(response);
  },

  delete: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memspaces/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  invite: async (memSpaceId, email, role = "viewer") => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memspaces/${memSpaceId || "personal"}/invite`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ email, role }),
    });
    return handleResponse(response);
  },

  merge: async (sourceId, targetId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/memspaces/merge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ sourceId, targetId }),
    });
    return handleResponse(response);
  },
};

export const peopleAPI = {
  list: async (memSpaceId) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }
    const url = `${API_URL}/people?memSpaceId=${memSpaceId}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  get: async (key, memSpaceId) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }
    const url = `${API_URL}/people/${key}?memSpaceId=${memSpaceId}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};

// Documents use dedicated metadata endpoints while local files continue through
// the existing Memory upload pipeline until document storage is fully separated.
export const documentsAPI = {
  list: async (memSpaceId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/documents?memSpaceId=${encodeURIComponent(memSpaceId)}`, { headers: { Authorization: `Bearer ${token}` } });
    return handleResponse(response);
  },
  get: async (id, memSpaceId = null) => {
    const token = getToken();
    const query = memSpaceId ? `?memSpaceId=${encodeURIComponent(memSpaceId)}` : "";
    const response = await fetch(`${API_URL}/documents/${id}${query}`, { headers: { Authorization: `Bearer ${token}` } });
    return handleResponse(response);
  },
  getFileBlob: async (id, memSpaceId = null) => {
    const token = getToken();
    const query = memSpaceId ? `?memSpaceId=${encodeURIComponent(memSpaceId)}` : "";
    const response = await fetch(`${API_URL}/documents/${id}/file${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.message || `Failed to fetch document file (${response.status})`);
    }
    const blob = await response.blob();
    const contentType = response.headers.get("content-type") || "application/octet-stream";
    return { blob, contentType };
  },
  getPreviewBlob: async (id, memSpaceId = null) => {
    const token = getToken();
    const query = memSpaceId ? `?memSpaceId=${encodeURIComponent(memSpaceId)}` : "";
    const response = await fetch(`${API_URL}/documents/${id}/preview${query}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.message || `Failed to fetch preview (${response.status})`);
    }
    return { blob: await response.blob() };
  },
  retrieve: async (query, memSpaceId, limit = 8) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/documents/retrieve`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ query, memSpaceId, limit }) });
    return handleResponse(response);
  },
  retry: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/documents/${id}/retry`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    return handleResponse(response);
  },
  createDocumentMemory: async (file, memSpaceId, sourceInfo = null) => {
    const token = getToken();
    const formData = new FormData();
    formData.append("media", file);
    formData.append("album", file.name);
    formData.append("title", file.name);
    formData.append("description", "");
    formData.append("memSpaceId", memSpaceId || "");
    if (sourceInfo?.source) formData.append("documentSource", sourceInfo.source);
    if (sourceInfo?.externalFileId) formData.append("documentSourceId", sourceInfo.externalFileId);
    const response = await fetch(`${API_URL}/memories/upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: formData });
    return handleResponse(response);
  },
  attachToMemory: async (memoryId, file, sourceInfo = null) => memoriesAPI.addMedia(memoryId, [file], sourceInfo),
};

export const askAPI = {
  groundedQuery: async (question, memSpaceId, limit = 8, documentId = null, targetContext = null) => {
    const token = getToken();
    const payload = { question, memSpaceId, limit };
    if (documentId) payload.documentId = documentId;
    if (targetContext) payload.targetContext = targetContext;
    const response = await fetch(`${API_URL}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },

  listConversations: async (memSpaceId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/ask/conversations?memSpaceId=${encodeURIComponent(memSpaceId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  createConversation: async (memSpaceId, title = "New Conversation") => {
    const token = getToken();
    const response = await fetch(`${API_URL}/ask/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ memSpaceId, title }),
    });
    return handleResponse(response);
  },

  getConversation: async (conversationId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/ask/conversations/${encodeURIComponent(conversationId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  deleteConversation: async (conversationId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/ask/conversations/${encodeURIComponent(conversationId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  sendMessage: async (conversationId, question, options = {}) => {
    const token = getToken();
    const payload = { question, ...options };
    const response = await fetch(`${API_URL}/ask/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },
};

export const journalsAPI = {
  list: async (memSpaceId) => {
    const token = getToken();
    const url = memSpaceId ? `${API_URL}/journals?memSpaceId=${encodeURIComponent(memSpaceId)}` : `${API_URL}/journals`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  create: async (data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/journals`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  get: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/journals/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  delete: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/journals/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },
};

export const videoJournalsAPI = {
  create: async (prompt, memSpaceId, albumId = null, allowLowerThreshold = false, targetDuration = 30, style = "nostalgic", extra = {}) => {
    const token = getToken();
    const extraObj = (extra && typeof extra === "object" && !Array.isArray(extra)) ? extra : {};
    const albumIdsParam = Array.isArray(extra) ? extra : extraObj.albumIds;

    const payload = { prompt, memSpaceId, albumId, allowLowerThreshold, targetDuration, style, ...extraObj };
    if (albumIdsParam && Array.isArray(albumIdsParam) && albumIdsParam.length > 0) {
      payload.albumIds = albumIdsParam;
    } else if (typeof albumId === "string" && albumId.includes(",")) {
      payload.albumIds = albumId.split(",").map(s => s.trim()).filter(Boolean);
    }
    const response = await fetch(`${API_URL}/video-journals`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    return handleResponse(response);
  },
  getStatus: async (taskId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/video-journals/${encodeURIComponent(taskId)}/status`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};


export const facesAPI = {
  list: async (memSpaceId) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }

    const response = await fetch(`${API_URL}/people/faces?memSpaceId=${encodeURIComponent(memSpaceId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  identify: async (clusterId, memSpaceId, payload) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }

    const response = await fetch(`${API_URL}/people/faces/${encodeURIComponent(clusterId)}/identify?memSpaceId=${encodeURIComponent(memSpaceId)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
    return handleResponse(response);
  },

  ignore: async (clusterId, memSpaceId, isIgnored = true) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }

    const response = await fetch(`${API_URL}/people/faces/${encodeURIComponent(clusterId)}/ignore?memSpaceId=${encodeURIComponent(memSpaceId)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ isIgnored })
    });
    return handleResponse(response);
  }
};

export const placesAPI = {
  list: async (memSpaceId) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }
    const url = `${API_URL}/places?memSpaceId=${memSpaceId}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  get: async (key, memSpaceId) => {
    const token = getToken();
    if (!memSpaceId) {
      throw new Error("memSpaceId is required");
    }
    const url = `${API_URL}/places/${key}?memSpaceId=${memSpaceId}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};

export const searchAPI = {
  query: async (q, memSpaceId) => {
    const token = getToken();
    const url = memSpaceId 
      ? `${API_URL}/search?q=${encodeURIComponent(q)}&memSpaceId=${memSpaceId}`
      : `${API_URL}/search?q=${encodeURIComponent(q)}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};

export const importsAPI = {
  upload: async (fileName, fileSize, fileType, memSpaceId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/imports/upload`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ fileName, fileSize, fileType, memSpaceId })
    });
    return handleResponse(response);
  }
};

export const notificationsAPI = {
  list: async () => {
    const token = getToken();
    if (!token) throw new Error("No token found");
    const response = await fetch(`${API_URL}/notifications`, { headers: { Authorization: `Bearer ${token}` } });
    return handleResponse(response);
  },

  markRead: async (id) => {
    const response = await fetch(`${API_URL}/notifications/${id}/read`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    return handleResponse(response);
  },

  remove: async (id) => {
    const response = await fetch(`${API_URL}/notifications/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    return handleResponse(response);
  },

  send: async (message, type = "info") => {
    const token = getToken();
    const response = await fetch(`${API_URL}/notifications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message, type }),
    });
    return handleResponse(response);
  },
};

export const friendsAPI = {
  list: async () => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  getSharedMemories: async () => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/shared-memories`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  sendRequest: async (userId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/request/${userId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  accept: async (friendshipId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/accept/${friendshipId}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  reject: async (friendshipId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/reject/${friendshipId}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  remove: async (friendshipId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/${friendshipId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  cancelRequest: async (friendshipId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/${friendshipId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  pendingRequests: async (type = "incoming") => {
    const token = getToken();
    const url = type === "sent" || type === "outgoing"
      ? `${API_URL}/friends/requests?type=sent`
      : `${API_URL}/friends/requests`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  sentRequests: async () => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/requests?type=sent`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },

  status: async (userId) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/friends/status/${userId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return handleResponse(response);
  },
};


export const eventsAPI = {
  list: async (memSpaceId) => {
    const token = getToken();
    const url = memSpaceId ? `${API_URL}/events?memSpaceId=${memSpaceId}` : `${API_URL}/events`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  get: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/events/${id}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  },

  create: async (data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    return handleResponse(response);
  },

  update: async (id, data) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/events/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(data)
    });
    return handleResponse(response);
  },

  delete: async (id) => {
    const token = getToken();
    const response = await fetch(`${API_URL}/events/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    return handleResponse(response);
  }
};

// Voice / Speech-to-Text API
// POST /api/voice/transcribe  → { transcript, language, duration }
export const voiceAPI = {
  /**
   * Send a recorded audio Blob to the backend for transcription.
   *
   * @param {Blob}   audioBlob    - The raw recorded audio Blob
   * @param {string} [language]  - BCP-47 tag, e.g. "en" (default)
   * @returns {Promise<{ transcript: string, language: string, duration: number|null }>}
   */
  transcribe: async (audioBlob, language = "en") => {
    const token = getToken();
    const formData = new FormData();
    formData.append("audio", audioBlob, "recording.webm");
    formData.append("lang",  language);

    // Do NOT set Content-Type manually — browser sets it with the correct boundary
    const response = await fetch(`${API_URL}/voice/transcribe`, {
      method:  "POST",
      headers: { Authorization: `Bearer ${token}` },
      body:    formData,
    });
    return handleResponse(response);
  },
};

/**
 * Video Frames API — access per-frame AI metadata for uploaded videos.
 */
export const videoFramesAPI = {
  /**
   * List all VideoFrames documents for a Memory album.
   * @param {string} albumId   - Memory._id
   * @param {string} memSpaceId
   */
  listByAlbum: async (albumId, memSpaceId) => {
    const token = getToken();
    const response = await fetch(
      `${API_URL}/video-frames?albumId=${encodeURIComponent(albumId)}&memSpaceId=${encodeURIComponent(memSpaceId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return handleResponse(response);
  },

  /**
   * Get the VideoFrames summary doc for a specific video media item.
   * @param {string} videoId    - media item id
   * @param {string} memSpaceId
   */
  getByVideoId: async (videoId, memSpaceId) => {
    const token = getToken();
    const query = memSpaceId ? `?memSpaceId=${encodeURIComponent(memSpaceId)}` : "";
    const response = await fetch(
      `${API_URL}/video-frames/by-video/${encodeURIComponent(videoId)}${query}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return handleResponse(response);
  },

  /**
   * Paginated list of FrameMetadata for a VideoFrames document.
   * @param {string} videoFramesId  - VideoFrames._id
   * @param {object} opts           - { page, limit, sort }
   */
  listFrames: async (videoFramesId, opts = {}) => {
    const token = getToken();
    const { page = 1, limit = 20, sort = "asc" } = opts;
    const response = await fetch(
      `${API_URL}/video-frames/${encodeURIComponent(videoFramesId)}/frames?page=${page}&limit=${limit}&sort=${sort}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return handleResponse(response);
  },

  /**
   * Full detail for a single FrameMetadata document.
   * @param {string} videoFramesId
   * @param {string} frameId
   */
  getFrame: async (videoFramesId, frameId) => {
    const token = getToken();
    const response = await fetch(
      `${API_URL}/video-frames/${encodeURIComponent(videoFramesId)}/frames/${encodeURIComponent(frameId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return handleResponse(response);
  },
};

