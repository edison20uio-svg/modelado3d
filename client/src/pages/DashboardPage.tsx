import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Box,
  Clock,
  Cpu,
  Download,
  FolderKanban,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import type { DashboardStats } from '@shared/types';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const PROVIDER_LABELS: Record<string, string> = {
  claude: 'Claude (Anthropic)',
  gemini: 'Gemini (Google)',
  openrouter: 'OpenRouter',
  demo: 'Modo Demo Local',
};

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Hace instantes';
  if (diffMin < 60) return `Hace ${diffMin} min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `Hace ${diffDays} d`;

  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getActionBadgeStyle(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes('CREATE') || upper.includes('GENERATE')) {
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  }
  if (upper.includes('DELETE')) {
    return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  }
  if (upper.includes('EXPORT')) {
    return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  }
  if (upper.includes('LOGIN')) {
    return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30';
  }
  return 'bg-slate-700/50 text-slate-300 border-slate-600/50';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await api.getDashboard();
      setStats(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el resumen del dashboard.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
        <p className="text-sm font-mono">Cargando telemetría del estudio...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[11px] font-mono uppercase tracking-wider mb-2">
            <Activity className="w-3 h-3" />
            Panel de Control CAD
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
            Bienvenido, <span className="text-amber-400">{user?.name}</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Supervisa tus piezas 3D constructivas, capas estructurales y
            actividad del motor de IA.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-medium transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Actualizar
          </button>

          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm shadow-lg shadow-amber-500/20 transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Nueva Pieza 3D
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-3 text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      {stats && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Piezas 3D */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">
                  Piezas 3D
                </span>
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <Box className="w-4 h-4 text-amber-400" />
                </div>
              </div>
              <p className="text-2xl font-bold font-mono text-slate-100">
                {stats.totalProjects}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Modelos en repositorio
              </p>
            </div>

            {/* Capas Totales */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">
                  Capas Totales
                </span>
                <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
                  <Layers className="w-4 h-4 text-cyan-400" />
                </div>
              </div>
              <p className="text-2xl font-bold font-mono text-slate-100">
                {stats.totalLayers}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Sub-ensambles constructivos
              </p>
            </div>

            {/* Usuarios Activos */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">
                  Usuarios Activos
                </span>
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <Users className="w-4 h-4 text-emerald-400" />
                </div>
              </div>
              <p className="text-2xl font-bold font-mono text-slate-100">
                {stats.activeUsers}
                <span className="text-sm font-normal text-slate-500">
                  {' '}
                  / {stats.totalUsers}
                </span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Equipo habilitado
              </p>
            </div>

            {/* Exportaciones */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-slate-400">
                  Exportaciones
                </span>
                <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                  <Download className="w-4 h-4 text-violet-400" />
                </div>
              </div>
              <p className="text-2xl font-bold font-mono text-slate-100">
                {stats.totalExports}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Archivos GLB / OBJ / STL
              </p>
            </div>

            {/* Proveedor IA Activo */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-cyan-500/40 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-400">
                  Proveedor IA Activo
                </span>
                <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
                  <Cpu className="w-4 h-4 text-cyan-400" />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      stats.activeProvider.configured
                        ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                        : 'bg-amber-400'
                    }`}
                  />
                  <p className="text-sm font-bold text-slate-100 truncate">
                    {PROVIDER_LABELS[stats.activeProvider.provider] ||
                      stats.activeProvider.provider}
                  </p>
                </div>
                <p
                  className="text-[11px] font-mono text-cyan-400/90 truncate mt-1"
                  title={stats.activeProvider.model}
                >
                  {stats.activeProvider.model}
                </p>
              </div>
              <Link
                to="/settings"
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-400 mt-2 transition-colors"
              >
                <Sliders className="w-3 h-3" />
                Configurar proveedor
              </Link>
            </div>
          </div>

          {/* Recent Projects Grid */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FolderKanban className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-semibold text-slate-100">
                  Proyectos Recientes
                </h2>
              </div>
              <Link
                to="/library"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Explorar Biblioteca ({stats.totalSuggestions})
              </Link>
            </div>

            {stats.recentProjects.length === 0 ? (
              <div className="p-10 rounded-2xl bg-slate-900/90 border border-slate-800 border-dashed text-center space-y-3">
                <Box className="w-10 h-10 text-slate-600 mx-auto" />
                <div>
                  <p className="text-sm font-medium text-slate-300">
                    Aún no hay piezas 3D guardadas
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Crea tu primer elemento estructural desde el Estudio 3D o
                    parte de una plantilla de la Biblioteca.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/studio')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Crear Primera Pieza
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {stats.recentProjects.map((project) => (
                  <div
                    key={project.id}
                    className="group p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[10px] font-mono uppercase tracking-wider">
                          {project.category || 'Estructura'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                          <Layers className="w-3.5 h-3.5 text-amber-400" />
                          {project.layerCount}{' '}
                          {project.layerCount === 1 ? 'capa' : 'capas'}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-semibold text-slate-100 group-hover:text-amber-400 transition-colors line-clamp-1">
                          {project.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          Autor:{' '}
                          <span className="text-slate-300">
                            {project.createdByName || 'Equipo CAD'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Clock className="w-3.5 h-3.5" />
                        {formatRelativeTime(project.updatedAt)}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/studio?projectId=${project.id}`)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500 text-slate-200 hover:text-slate-950 font-medium text-xs transition-colors"
                      >
                        Abrir en Estudio
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Activity Log */}
          <section className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Activity className="w-4 h-4 text-cyan-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  Registro de Actividad en Tiempo Real
                </h2>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Últimos {stats.recentActivities.length} eventos
              </span>
            </div>

            {stats.recentActivities.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay eventos registrados todavía.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-[11px] font-mono uppercase tracking-wider text-slate-500 bg-slate-950/40">
                      <th className="py-3 px-5">Usuario</th>
                      <th className="py-3 px-4">Acción</th>
                      <th className="py-3 px-4">Entidad</th>
                      <th className="py-3 px-4">Detalle</th>
                      <th className="py-3 px-5 text-right">Fecha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {stats.recentActivities.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-5 font-medium text-slate-200 whitespace-nowrap">
                          {item.userName || 'Sistema'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono uppercase border ${getActionBadgeStyle(
                              item.action
                            )}`}
                          >
                            {item.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-cyan-400/90 whitespace-nowrap">
                          {item.entityType}
                        </td>
                        <td className="py-3 px-4 text-slate-400 max-w-md truncate">
                          {item.details}
                        </td>
                        <td className="py-3 px-5 text-right text-slate-500 font-mono whitespace-nowrap">
                          {formatRelativeTime(item.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
