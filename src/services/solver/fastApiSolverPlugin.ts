import axios from 'axios';
import type { OptimizationParams, OptimizationResult, SolverBackendPlugin, PlanningRow } from './types';

// Backends solveur connus, proposés dans la liste des réglages
export const SOLVER_URL_PRESETS: { label: string; url: string }[] = [
  { label: 'Render', url: 'https://tds-backend-wyuz.onrender.com/api/optimize' },
  { label: 'Hugging Face (TY)', url: 'https://ttttty-ty.hf.space/api/optimize' },
];

export const DEFAULT_SOLVER_URL =
  import.meta.env.VITE_API_URL || 'https://ttttty-ty.hf.space/api/optimize';

/**
 * Plug-in pour le backend solver standard FastAPI / Python.
 * Compatible avec tout hébergeur (Render, Fly.io, Cloud Run, AWS, VPS, serveur local, etc.).
 */
export class FastApiSolverPlugin implements SolverBackendPlugin {
  readonly id = 'fastapi-http';
  readonly name = 'FastAPI Solver Service (Render / HTTP)';

  private defaultEndpoint: string;

  constructor(endpoint: string = DEFAULT_SOLVER_URL) {
    this.defaultEndpoint = endpoint;
  }

  /**
   * Résout l'URL effective :
   * 1. URL spécifiée dans la configuration utilisateur (config.SOLVER_URL)
   * 2. URL par défaut du plug-in (variable d'environnement ou Render)
   */
  private resolveUrl(params: OptimizationParams): string {
    return params.config.SOLVER_URL?.trim() || this.defaultEndpoint;
  }

  async optimize(params: OptimizationParams): Promise<OptimizationResult> {
    const url = this.resolveUrl(params);

    try {
      const payload = {
        year: params.year,
        start_day: params.startDay,
        end_day: params.endDay,
        config: params.config,
        pre_assignments: params.preAssignments,
        soft_assignments: params.softConstraints,
        orange_assignments: params.orangeConstraints,
        optional_coverage: params.optionalCoverage,
        locked_days: params.lockedDays,
      };

      const res = await axios.post<{
        status?: string;
        algorithm_status?: string;
        message?: string;
        data?: PlanningRow[];
      }>(url, payload, {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: ((params.config.CONTRAT?.SOLVER_TIME_LIMIT || 25) + 30) * 1000,
      });

      if (res.data && res.data.data) {
        return {
          success: true,
          data: res.data.data,
          algorithmStatus: res.data.algorithm_status || res.data.status || 'OK',
        };
      }

      return {
        success: false,
        message: res.data?.message || 'Infeasible',
        algorithmStatus: res.data?.algorithm_status,
      };
    } catch (error: unknown) {
      let errorMessage = 'Erreur lors de la communication avec le backend';

      if (axios.isAxiosError(error)) {
        if (error.response) {
          const detail = (error.response.data as { detail?: string; message?: string })?.detail
            || (error.response.data as { detail?: string; message?: string })?.message;
          errorMessage = `Erreur backend (${error.response.status}): ${detail || error.message}`;
        } else if (error.code === 'ECONNABORTED') {
          errorMessage = "Délai d'attente dépassé (timeout) pour le calcul du planning";
        } else if (error.request) {
          errorMessage = `Impossible de contacter le serveur backend à l'adresse : ${url}`;
        } else {
          errorMessage = error.message;
        }
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }

      return {
        success: false,
        message: errorMessage,
      };
    }
  }

  async checkHealth(): Promise<{ ok: boolean; message?: string }> {
    try {
      // Déduire l'URL racine de base depuis l'endpoint optimize
      const base = this.defaultEndpoint.replace(/\/api\/optimize\/?$/, '');
      const res = await axios.get<{ status?: string }>(base || '/', { timeout: 5000 });
      return { ok: res.status >= 200 && res.status < 300, message: res.data?.status || 'OK' };
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Erreur inconnue';
      return { ok: false, message };
    }
  }
}
