# Architecture Plug-in Solveur Backend

Ce répertoire isole la communication avec le backend d'optimisation (solveur de plannings) sous forme de **plug-in**.

## Objectif

Permettre de **changer facilement de prestataire ou d'hébergeur** pour le backend (ex: Render, AWS Lambda, Google Cloud Run, Fly.io, VPS dédié, ou un solveur alternatif) sans modifier la logique de l'application React.

## Structure

- [`types.ts`](./types.ts) : Contrat d'interface TypeScript (`SolverBackendPlugin`, `OptimizationParams`, `OptimizationResult`).
- [`fastApiSolverPlugin.ts`](./fastApiSolverPlugin.ts) : Implémentation du plug-in pour l'API HTTP FastAPI (utilise Render par défaut).
- [`index.ts`](./index.ts) : Registre des plug-ins et fonction d'optimisation universelle `optimizePlanning`.

## Changer de prestataire

### Option 1 : Même API, nouvel hébergeur (ex: Fly.io, Cloud Run, VPS)
Il suffit de changer l'URL du backend :
- Soit via la variable d'environnement `VITE_API_URL` dans un fichier `.env`.
- Soit directement dans l'interface (champ *SOLVER BACKEND* dans la barre latérale).
- Soit dans la configuration exportée (`config.SOLVER_URL`).

### Option 2 : Nouveau prestataire avec un contrat d'API différent
Créez une nouvelle classe implémentant `SolverBackendPlugin` :

```typescript
import type { SolverBackendPlugin, OptimizationParams, OptimizationResult } from './types';

export class MonNouveauPrestatairePlugin implements SolverBackendPlugin {
  readonly id = 'mon-prestataire';
  readonly name = 'Mon Prestataire Cloud';

  async optimize(params: OptimizationParams): Promise<OptimizationResult> {
    // 1. Adapter les paramètres au format attendu par le prestataire
    // 2. Appeler l'API du prestataire
    // 3. Renvoyer { success: true, data: [...] } ou { success: false, message: '...' }
  }
}
```

Puis activez-le dans [`index.ts`](./index.ts) :
```typescript
import { MonNouveauPrestatairePlugin } from './monNouveauPrestatairePlugin';

setActiveSolverPlugin(new MonNouveauPrestatairePlugin());
```
