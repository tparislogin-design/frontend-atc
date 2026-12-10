export interface ExclusionRule {
  agent1: string;
  agent2: string;
  isStrict: boolean;
  days: number[]; // 0=Dimanche, 1=Lundi, ..., 6=Samedi
}

export interface AppConfig {
  ANNEE: number;
  SHEET_URL?: string;
  SOLVER_URL?: string; // URL optionnelle du backend solver pour changer de prestataire
  CONTROLEURS: string[];
  CONTROLLERS_AFFECTES_BUREAU?: string[];
  CONTROLLERS_PARITE_STRICTE?: string[];
  CONTROLLERS_TRIPLET?: string[];
  CONTROLLERS_TRIPLET_STRICTE?: string[];
  AGENT_WORK_RATES?: { [agentName: string]: number };
  AGENT_BALANCES?: { [agentName: string]: number }; 
  EXCLUSIONS?: ExclusionRule[];
  VACATIONS: {
    [code: string]: {
      debut: number;
      fin: number;
    };
  };
  CYCLES?: {
    [agentName: string]: {
      OR: string[][];
      ARGENT: string[][];
      STRICT_MODE?: boolean;
      BONUS_OR?: number;
      BONUS_ARGENT?: number;
    };
  };
  CONTRAT: {
    MIN_REST_HOURS: number;
    MAX_CONSECUTIVE_SHIFTS: number;
    MAX_HOURS_WEEK_CALENDAR: number;
    MAX_HOURS_7_ROLLING: number;
    MAX_BACKTRACKS?: number;
    SOLVER_TIME_LIMIT?: number;
    BUFFER_DAYS?: number;
    REQUIRE_2_CONSECUTIVE_REST_DAYS?: boolean;
    REST_DAYS_MODE?: 'rolling_7' | 'calendar_week' | 'none';
    MAX_SHIFT_TOLERANCE?: number;
    LOCKED_UNTIL_DAY?: number;
    // NOUVEAUX CHAMPS (Poids de pondération algorithmique)
    WEIGHT_EQUITY?: number;
    WEIGHT_OPTIONAL?: number;
  };
}