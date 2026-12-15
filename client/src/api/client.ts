import type {
  AIGenerateRequest,
  AIGenerateResponse,
  AIProviderConfig,
  AIProviderName,
  AuthResponse,
  ChatMessage,
  DashboardStats,
  ModelLayer,
  Project3D,
  SuggestionCategory,
  SuggestionItem,
  UpdateAIProviderPayload,
  User,
  UserRole,
} from '@shared/types';

const TOKEN_KEY = 'construct3d_token';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = api.getToken();
  const headers = new Headers(options.headers);

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const message =
      (data && (data.error || data.message)) ||
      `Error HTTP ${response.status}: ${response.statusText}`;
    throw new Error(message);
  }

  return data as T;
}

export const api = {
  getToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  setToken(token: string | null): void {
    try {
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  me(): Promise<{ user: User }> {
    return request<{ user: User }>('/auth/me');
  },

  getDashboard(): Promise<DashboardStats> {
    return request<DashboardStats>('/dashboard');
  },

  getUsers(): Promise<{ users: User[] }> {
    return request<{ users: User[] }>('/users');
  },

  createUser(data: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<{ user: User }> {
    return request<{ user: User }>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateUser(
    id: number,
    data: { name?: string; role?: UserRole; active?: boolean; password?: string }
  ): Promise<{ user: User }> {
    return request<{ user: User }>(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteUser(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/users/${id}`, {
      method: 'DELETE',
    });
  },

  getAISettings(): Promise<{ providers: AIProviderConfig[] }> {
    return request<{ providers: AIProviderConfig[] }>('/settings/ai');
  },

  updateAISettings(
    payload: UpdateAIProviderPayload
  ): Promise<{ provider: AIProviderConfig; providers: AIProviderConfig[] }> {
    return request<{ provider: AIProviderConfig; providers: AIProviderConfig[] }>(
      '/settings/ai',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  testAIProvider(payload: {
    provider: AIProviderName;
    apiKey?: string;
    model?: string;
  }): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
    return request<{ ok: boolean; message: string; latencyMs?: number }>(
      '/settings/ai/test',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getProjects(): Promise<{ projects: Project3D[] }> {
    return request<{ projects: Project3D[] }>('/projects');
  },

  getProject(id: number): Promise<{ project: Project3D }> {
    return request<{ project: Project3D }>(`/projects/${id}`);
  },

  createProject(data: {
    name: string;
    description?: string;
    category?: string;
    layers?: ModelLayer[];
    messages?: ChatMessage[];
  }): Promise<{ project: Project3D }> {
    return request<{ project: Project3D }>('/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateProject(id: number, data: Partial<Project3D>): Promise<{ project: Project3D }> {
    return request<{ project: Project3D }>(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteProject(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/projects/${id}`, {
      method: 'DELETE',
    });
  },

  logExport(projectId: number, format: 'glb' | 'obj' | 'stl'): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/projects/${projectId}/export`, {
      method: 'POST',
      body: JSON.stringify({ format }),
    });
  },

  generate3D(payload: AIGenerateRequest): Promise<AIGenerateResponse> {
    return request<AIGenerateResponse>('/ai/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSuggestions(params?: {
    category?: string;
    search?: string;
  }): Promise<{ suggestions: SuggestionItem[] }> {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'Todas') {
      query.set('category', params.category);
    }
    if (params?.search?.trim()) {
      query.set('search', params.search.trim());
    }
    const qs = query.toString();
    return request<{ suggestions: SuggestionItem[] }>(
      `/suggestions${qs ? `?${qs}` : ''}`
    );
  },

  createSuggestion(data: {
    title: string;
    category: SuggestionCategory;
    description: string;
    prompt: string;
    dimensionsLabel: string;
    suggestedLayers: string[];
  }): Promise<{ suggestion: SuggestionItem }> {
    return request<{ suggestion: SuggestionItem }>('/suggestions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteSuggestion(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/suggestions/${id}`, {
      method: 'DELETE',
    });
  },
};
