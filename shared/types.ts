// Contratos compartidos entre Backend y Frontend de Construct3D Studio

export type UserRole = 'SUPER_ADMIN' | 'ARCHITECT' | 'VIEWER';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type AIProviderName = 'claude' | 'gemini' | 'openrouter';

export interface AIProviderConfig {
  provider: AIProviderName;
  model: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface UpdateAIProviderPayload {
  provider: AIProviderName;
  apiKey?: string;
  model: string;
  isActive?: boolean;
}

export type ConstructionMaterial =
  | 'concrete'
  | 'steel'
  | 'rebar'
  | 'brick'
  | 'wood'
  | 'glass'
  | 'aluminum'
  | 'asphalt'
  | 'insulation';

export type PrimitiveType =
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'torus';

export interface GeometryPrimitive {
  id: string;
  name: string;
  type: PrimitiveType;
  /** Dimensiones en metros: box=[w,h,d], cylinder=[radiusTop,radiusBottom,height], cone=[radius,height], sphere=[radius], torus=[radius,tube] */
  dimensions: number[];
  /** Posición [x, y, z] en metros */
  position: [number, number, number];
  /** Rotación [x, y, z] en radianes */
  rotation: [number, number, number];
  material: ConstructionMaterial;
  /** Color hexadecimal opcional para sobreescribir el material base */
  color?: string;
  opacity?: number;
  wireframe?: boolean;
}

export interface ModelLayer {
  id: string;
  name: string;
  description?: string;
  color: string;
  visible: boolean;
  locked: boolean;
  order: number;
  primitives: GeometryPrimitive[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imageDataUrl?: string;
  mode?: 'full' | 'layer';
  targetLayerId?: string;
  providerUsed?: string;
  createdAt: string;
}

export interface Project3D {
  id: number;
  name: string;
  description: string;
  category: string;
  layers: ModelLayer[];
  messages: ChatMessage[];
  createdBy: number;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AIGenerateRequest {
  projectId?: number;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
  mode: 'full' | 'layer';
  targetLayerId?: string;
  targetLayerName?: string;
  existingLayers: ModelLayer[];
  providerOverride?: AIProviderName;
}

export interface AIGenerateResponse {
  summary: string;
  providerUsed: string;
  modelUsed: string;
  usedFallback: boolean;
  mode: 'full' | 'layer';
  layers: ModelLayer[];
  notes?: string;
}

export type SuggestionCategory =
  | 'Cimentaciones'
  | 'Estructuras'
  | 'Prefabricados'
  | 'Uniones Metálicas'
  | 'Muros y Fachadas'
  | 'Instalaciones';

export interface SuggestionItem {
  id: number;
  title: string;
  category: SuggestionCategory;
  description: string;
  prompt: string;
  dimensionsLabel: string;
  suggestedLayers: string[];
  previewLayers?: ModelLayer[];
  createdBy?: number;
  createdAt: string;
}

export interface ActivityLog {
  id: number;
  userId?: number | null;
  userName: string;
  action: string;
  entityType: string;
  details: string;
  createdAt: string;
}

export interface DashboardStats {
  totalProjects: number;
  totalLayers: number;
  totalUsers: number;
  activeUsers: number;
  totalSuggestions: number;
  totalExports: number;
  activeProvider: {
    provider: AIProviderName | 'demo';
    model: string;
    configured: boolean;
  };
  recentActivities: ActivityLog[];
  recentProjects: Array<{
    id: number;
    name: string;
    category: string;
    layerCount: number;
    updatedAt: string;
    createdByName: string;
  }>;
}
