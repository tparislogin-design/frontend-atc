import { FastApiSolverPlugin, DEFAULT_SOLVER_URL } from './fastApiSolverPlugin';
import type { OptimizationParams, OptimizationResult, SolverBackendPlugin } from './types';

export * from './types';
export * from './fastApiSolverPlugin';

// Registre des plug-ins disponibles
const pluginsRegistry = new Map<string, SolverBackendPlugin>();

// Plug-in par défaut initialisé avec FastAPI / Render
const defaultPlugin = new FastApiSolverPlugin(DEFAULT_SOLVER_URL);
pluginsRegistry.set(defaultPlugin.id, defaultPlugin);

let activePlugin: SolverBackendPlugin = defaultPlugin;

/**
 * Enregistre un nouveau plug-in de prestataire backend.
 */
export function registerSolverPlugin(plugin: SolverBackendPlugin): void {
  pluginsRegistry.set(plugin.id, plugin);
}

/**
 * Récupère un plug-in par son identifiant.
 */
export function getSolverPlugin(id: string): SolverBackendPlugin | undefined {
  return pluginsRegistry.get(id);
}

/**
 * Retourne la liste de tous les plug-ins enregistrés.
 */
export function getAvailableSolverPlugins(): SolverBackendPlugin[] {
  return Array.from(pluginsRegistry.values());
}

/**
 * Définit le plug-in de prestataire actif utilisé pour les optimisations.
 */
export function setActiveSolverPlugin(pluginOrId: SolverBackendPlugin | string): void {
  if (typeof pluginOrId === 'string') {
    const found = pluginsRegistry.get(pluginOrId);
    if (!found) {
      throw new Error(`Le plug-in solver avec l'id "${pluginOrId}" n'est pas enregistré.`);
    }
    activePlugin = found;
  } else {
    activePlugin = pluginOrId;
    registerSolverPlugin(pluginOrId);
  }
}

/**
 * Retourne le plug-in actif.
 */
export function getActiveSolverPlugin(): SolverBackendPlugin {
  return activePlugin;
}

/**
 * Point d'entrée principal pour demander l'optimisation d'un planning.
 * Utilise le plug-in actif configuré, ou un plug-in spécifique passé en paramètre.
 */
export async function optimizePlanning(
  params: OptimizationParams,
  plugin: SolverBackendPlugin = activePlugin
): Promise<OptimizationResult> {
  return plugin.optimize(params);
}
