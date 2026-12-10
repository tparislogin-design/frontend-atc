import type { AppConfig } from '../../utils/types';

/**
 * Paramètres nécessaires pour lancer le calcul d'optimisation d'un planning.
 */
export interface OptimizationParams {
  year: number;
  startDay: number;
  endDay: number;
  config: AppConfig;
  preAssignments: Record<string, Record<string, string | string[]>>;
  softConstraints: string[];
  orangeConstraints: string[];
  optionalCoverage: Record<string, string[]>;
  lockedDays: number[];
}

/**
 * Ligne d'affectation planning (agent + code par jour ou métadonnées)
 */
export type PlanningRow = Record<string, string | number>;

/**
 * Résultat unifié retourné par n'importe quel prestataire/solveur backend.
 */
export interface OptimizationResult {
  success: boolean;
  data?: PlanningRow[];
  algorithmStatus?: string;
  message?: string;
}

/**
 * Interface du Plug-in / Adaptateur Backend de Résolution.
 * Permet d'interchanger le prestataire ou le mécanisme de calcul sans modifier l'application.
 */
export interface SolverBackendPlugin {
  /** Identifiant unique ou nom lisible du prestataire/plug-in */
  readonly id: string;
  readonly name: string;

  /**
   * Lance l'optimisation et renvoie le planning calculé ou une erreur explicite.
   */
  optimize(params: OptimizationParams): Promise<OptimizationResult>;

  /**
   * Optionnel : tester la connectivité avec le prestataire (healthcheck / ping).
   */
  checkHealth?(): Promise<{ ok: boolean; message?: string }>;
}
