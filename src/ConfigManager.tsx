import React, { useState } from 'react';
import type { AppConfig, ExclusionRule } from './utils/types';
import { decimalToTime, timeToDecimal } from './utils/utils';

interface ConfigManagerProps {
  config: AppConfig;
  onUpdateConfig: (newConfig: AppConfig) => void;
  year: number;
  onYearChange: (y: string) => void;
  startDay: number;
  endDay: number;
  onStartDayChange: (d: number) => void;
  onEndDayChange: (d: number) => void;
  onExportConfig: () => void;
  onImportConfig: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onImportSheet?: () => void;
  onUrlChange?: (url: string) => void;
}

const JOURS_SEMAINE = [
  { id: 1, label: 'Lun' },
  { id: 2, label: 'Mar' },
  { id: 3, label: 'Mer' },
  { id: 4, label: 'Jeu' },
  { id: 5, label: 'Ven' },
  { id: 6, label: 'Sam' },
  { id: 0, label: 'Dim' }
];

export const ConfigManager: React.FC<ConfigManagerProps> = ({
  config,
  onUpdateConfig,
  year,
  onYearChange,
  startDay,
  endDay,
  onStartDayChange,
  onEndDayChange,
  onExportConfig,
  onImportConfig,
  onImportSheet,
  onUrlChange
}) => {
  // Navigation onglets principaux
  const [activeTab, setActiveTab] = useState<'controllers' | 'exclusions' | 'vacations' | 'contrat' | 'files'>('controllers');
  
  // Contrôleurs : mode vue ('table' = vue récapitulative de tous les contrôleurs, 'detail' = fiche d'un contrôleur)
  const [viewMode, setViewMode] = useState<'table' | 'detail'>('table');
  const [selectedAgent, setSelectedAgent] = useState<string>(config.CONTROLEURS[0] || "");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState<'all' | 'bureau' | 'ops' | 'parttime' | 'cycles'>('all');

  // Formulaire d'ajout de cycle
  const [newOr1, setNewOr1] = useState("");
  const [newOr2, setNewOr2] = useState("");
  const [newAg1, setNewAg1] = useState("");
  const [newAg2, setNewAg2] = useState("");

  // Formulaire d'exclusion (global ou contextuel)
  const [exclPartner, setExclPartner] = useState("");
  const [exclGlobalA1, setExclGlobalA1] = useState("");
  const [exclGlobalA2, setExclGlobalA2] = useState("");
  const [exclIsStrict, setExclIsStrict] = useState(true);
  const [exclDays, setExclDays] = useState<number[]>([]);

  // Formulaire de nouvelle vacation
  const [newVacCode, setNewVacCode] = useState("");
  const [newVacStart, setNewVacStart] = useState("08:00");
  const [newVacEnd, setNewVacEnd] = useState("17:00");

  const shifts = Object.keys(config.VACATIONS || {});

  // ==========================================
  // HELPERS ACTIONS CONTRÔLEURS
  // ==========================================

  const handleAddAgent = () => {
    const raw = window.prompt("Trigramme ou identifiant du nouveau contrôleur :")?.toUpperCase().trim();
    if (!raw) return;
    if (config.CONTROLEURS.includes(raw)) {
      alert("Ce contrôleur existe déjà !");
      return;
    }
    const updated = {
      ...config,
      CONTROLEURS: [...config.CONTROLEURS, raw]
    };
    onUpdateConfig(updated);
    setSelectedAgent(raw);
    setViewMode('detail');
  };

  const handleRenameAgent = (oldName: string) => {
    const newName = window.prompt(`Renommer le contrôleur ${oldName} en :`, oldName)?.toUpperCase().trim();
    if (!newName || newName === oldName) return;
    if (config.CONTROLEURS.includes(newName)) {
      alert("Ce trigramme est déjà utilisé !");
      return;
    }

    const newControllers = config.CONTROLEURS.map(a => a === oldName ? newName : a);
    const newConfig: AppConfig = { ...config, CONTROLEURS: newControllers };

    if (newConfig.AGENT_WORK_RATES && newConfig.AGENT_WORK_RATES[oldName] !== undefined) {
      newConfig.AGENT_WORK_RATES[newName] = newConfig.AGENT_WORK_RATES[oldName];
      delete newConfig.AGENT_WORK_RATES[oldName];
    }
    if (newConfig.AGENT_BALANCES && newConfig.AGENT_BALANCES[oldName] !== undefined) {
      newConfig.AGENT_BALANCES[newName] = newConfig.AGENT_BALANCES[oldName];
      delete newConfig.AGENT_BALANCES[oldName];
    }
    if (newConfig.CONTROLLERS_AFFECTES_BUREAU?.includes(oldName)) {
      newConfig.CONTROLLERS_AFFECTES_BUREAU = newConfig.CONTROLLERS_AFFECTES_BUREAU.map(a => a === oldName ? newName : a);
    }
    if (newConfig.CONTROLLERS_PARITE_STRICTE?.includes(oldName)) {
      newConfig.CONTROLLERS_PARITE_STRICTE = newConfig.CONTROLLERS_PARITE_STRICTE.map(a => a === oldName ? newName : a);
    }
    if (newConfig.CONTROLLERS_TRIPLET?.includes(oldName)) {
      newConfig.CONTROLLERS_TRIPLET = newConfig.CONTROLLERS_TRIPLET.map(a => a === oldName ? newName : a);
    }
    if (newConfig.CONTROLLERS_TRIPLET_STRICTE?.includes(oldName)) {
      newConfig.CONTROLLERS_TRIPLET_STRICTE = newConfig.CONTROLLERS_TRIPLET_STRICTE.map(a => a === oldName ? newName : a);
    }
    if (newConfig.CYCLES && newConfig.CYCLES[oldName]) {
      newConfig.CYCLES[newName] = newConfig.CYCLES[oldName];
      delete newConfig.CYCLES[oldName];
    }
    if (newConfig.EXCLUSIONS) {
      newConfig.EXCLUSIONS = newConfig.EXCLUSIONS.map(e => ({
        ...e,
        agent1: e.agent1 === oldName ? newName : e.agent1,
        agent2: e.agent2 === oldName ? newName : e.agent2
      }));
    }

    onUpdateConfig(newConfig);
    if (selectedAgent === oldName) setSelectedAgent(newName);
  };

  const handleDeleteAgent = (agentToRemove: string) => {
    if (!window.confirm(`Supprimer définitivement le contrôleur ${agentToRemove} et tous ses réglages associés ?`)) return;

    const newControllers = config.CONTROLEURS.filter(a => a !== agentToRemove);
    const newConfig: AppConfig = { ...config, CONTROLEURS: newControllers };

    if (newConfig.AGENT_WORK_RATES) delete newConfig.AGENT_WORK_RATES[agentToRemove];
    if (newConfig.AGENT_BALANCES) delete newConfig.AGENT_BALANCES[agentToRemove];
    if (newConfig.CYCLES) delete newConfig.CYCLES[agentToRemove];
    if (newConfig.CONTROLLERS_AFFECTES_BUREAU) {
      newConfig.CONTROLLERS_AFFECTES_BUREAU = newConfig.CONTROLLERS_AFFECTES_BUREAU.filter(a => a !== agentToRemove);
    }
    if (newConfig.CONTROLLERS_PARITE_STRICTE) {
      newConfig.CONTROLLERS_PARITE_STRICTE = newConfig.CONTROLLERS_PARITE_STRICTE.filter(a => a !== agentToRemove);
    }
    if (newConfig.CONTROLLERS_TRIPLET) {
      newConfig.CONTROLLERS_TRIPLET = newConfig.CONTROLLERS_TRIPLET.filter(a => a !== agentToRemove);
    }
    if (newConfig.CONTROLLERS_TRIPLET_STRICTE) {
      newConfig.CONTROLLERS_TRIPLET_STRICTE = newConfig.CONTROLLERS_TRIPLET_STRICTE.filter(a => a !== agentToRemove);
    }
    if (newConfig.EXCLUSIONS) {
      newConfig.EXCLUSIONS = newConfig.EXCLUSIONS.filter(e => e.agent1 !== agentToRemove && e.agent2 !== agentToRemove);
    }

    onUpdateConfig(newConfig);
    if (selectedAgent === agentToRemove) {
      setSelectedAgent(newControllers[0] || "");
      if (newControllers.length === 0) setViewMode('table');
    }
  };

  const handleMoveAgent = (index: number, direction: 'UP' | 'DOWN') => {
    const list = [...config.CONTROLEURS];
    if (direction === 'UP' && index > 0) {
      [list[index - 1], list[index]] = [list[index], list[index - 1]];
    } else if (direction === 'DOWN' && index < list.length - 1) {
      [list[index + 1], list[index]] = [list[index], list[index + 1]];
    } else {
      return;
    }
    onUpdateConfig({ ...config, CONTROLEURS: list });
  };

  // Réglages individuels par agent
  const handleToggleBureau = (agent: string) => {
    const list = config.CONTROLLERS_AFFECTES_BUREAU || [];
    const isBureau = list.includes(agent);
    const newList = isBureau ? list.filter(a => a !== agent) : [...list, agent];
    onUpdateConfig({ ...config, CONTROLLERS_AFFECTES_BUREAU: newList });
  };

  // Parité stricte, Triplet et Triplet stricte sont mutuellement exclusifs :
  // activer l'un retire l'agent des deux autres listes.
  type RythmeKey = 'CONTROLLERS_PARITE_STRICTE' | 'CONTROLLERS_TRIPLET' | 'CONTROLLERS_TRIPLET_STRICTE';
  const RYTHME_KEYS: RythmeKey[] = ['CONTROLLERS_PARITE_STRICTE', 'CONTROLLERS_TRIPLET', 'CONTROLLERS_TRIPLET_STRICTE'];

  const handleToggleRythme = (agent: string, key: RythmeKey) => {
    const isActive = (config[key] || []).includes(agent);
    const newConfig: AppConfig = { ...config };
    for (const k of RYTHME_KEYS) {
      newConfig[k] = (config[k] || []).filter(a => a !== agent);
    }
    if (!isActive) newConfig[key] = [...(newConfig[key] || []), agent];
    onUpdateConfig(newConfig);
  };

  const handleToggleParite = (agent: string) => handleToggleRythme(agent, 'CONTROLLERS_PARITE_STRICTE');

  // Cycle du badge Triplet dans le tableau : Non -> Triplet -> Triplet stricte -> Non
  const handleCycleTriplet = (agent: string) => {
    if ((config.CONTROLLERS_TRIPLET_STRICTE || []).includes(agent)) {
      handleToggleRythme(agent, 'CONTROLLERS_TRIPLET_STRICTE');
    } else if ((config.CONTROLLERS_TRIPLET || []).includes(agent)) {
      handleToggleRythme(agent, 'CONTROLLERS_TRIPLET_STRICTE');
    } else {
      handleToggleRythme(agent, 'CONTROLLERS_TRIPLET');
    }
  };

  const handleSetRate = (agent: string, rate: number) => {
    const rates = { ...(config.AGENT_WORK_RATES || {}) };
    if (rate === 100) {
      delete rates[agent];
    } else {
      rates[agent] = rate;
    }
    onUpdateConfig({ ...config, AGENT_WORK_RATES: rates });
  };

  const handleSetBalance = (agent: string, deltaOrVal: number, isAbsolute = false) => {
    const current = (config.AGENT_BALANCES && config.AGENT_BALANCES[agent]) || 0;
    const nextVal = isAbsolute ? deltaOrVal : current + deltaOrVal;
    const balances = { ...(config.AGENT_BALANCES || {}) };
    if (nextVal === 0) {
      delete balances[agent];
    } else {
      balances[agent] = nextVal;
    }
    onUpdateConfig({ ...config, AGENT_BALANCES: balances });
  };

  const handleCycleSetting = (agent: string, field: 'STRICT_MODE' | 'BONUS_OR' | 'BONUS_ARGENT', value: boolean | number) => {
    const currentCycles = config.CYCLES || {};
    const agentCycles = currentCycles[agent] || { OR: [], ARGENT: [] };
    const updatedAgent = { ...agentCycles, [field]: value };
    onUpdateConfig({ ...config, CYCLES: { ...currentCycles, [agent]: updatedAgent } });
  };

  const handleAddCyclePair = (agent: string, type: 'OR' | 'ARGENT') => {
    const v1 = type === 'OR' ? newOr1 : newAg1;
    const v2 = type === 'OR' ? newOr2 : newAg2;
    if (!v1 || !v2) {
      alert("Veuillez sélectionner les deux vacations de la séquence.");
      return;
    }
    const currentCycles = config.CYCLES || {};
    const agentCycles = currentCycles[agent] || { OR: [], ARGENT: [] };
    const list = agentCycles[type] || [];
    if (list.some((pair: string[]) => pair[0] === v1 && pair[1] === v2)) {
      alert("Cette séquence existe déjà pour ce contrôleur !");
      return;
    }
    const updatedAgent = { ...agentCycles, [type]: [...list, [v1, v2]] };
    onUpdateConfig({ ...config, CYCLES: { ...currentCycles, [agent]: updatedAgent } });
    if (type === 'OR') { setNewOr1(""); setNewOr2(""); }
    else { setNewAg1(""); setNewAg2(""); }
  };

  const handleDeleteCyclePair = (agent: string, type: 'OR' | 'ARGENT', index: number) => {
    const currentCycles = config.CYCLES || {};
    const agentCycles = currentCycles[agent];
    if (!agentCycles) return;
    const list = [...(agentCycles[type] || [])];
    list.splice(index, 1);
    onUpdateConfig({ ...config, CYCLES: { ...currentCycles, [agent]: { ...agentCycles, [type]: list } } });
  };

  // Incompatibilités
  const handleAddExclusionForAgent = (agent: string) => {
    if (!exclPartner) {
      alert("Choisissez le contrôleur en binôme incompatible.");
      return;
    }
    if (exclPartner === agent) {
      alert("Un contrôleur ne peut être incompatible avec lui-même !");
      return;
    }
    const current = config.EXCLUSIONS || [];
    const exists = current.some(e => 
      (e.agent1 === agent && e.agent2 === exclPartner) || (e.agent1 === exclPartner && e.agent2 === agent)
    );
    if (exists) {
      alert("Une règle d'incompatibilité existe déjà pour cette paire.");
      return;
    }
    const newExcl: ExclusionRule = {
      agent1: agent,
      agent2: exclPartner,
      isStrict: exclIsStrict,
      days: exclDays
    };
    onUpdateConfig({ ...config, EXCLUSIONS: [...current, newExcl] });
    setExclPartner("");
    setExclDays([]);
    setExclIsStrict(true);
  };

  const handleAddGlobalExclusion = () => {
    if (!exclGlobalA1 || !exclGlobalA2) {
      alert("Sélectionnez 2 contrôleurs.");
      return;
    }
    if (exclGlobalA1 === exclGlobalA2) {
      alert("Un contrôleur ne peut être incompatible avec lui-même !");
      return;
    }
    const current = config.EXCLUSIONS || [];
    const exists = current.some(e => 
      (e.agent1 === exclGlobalA1 && e.agent2 === exclGlobalA2) || (e.agent1 === exclGlobalA2 && e.agent2 === exclGlobalA1)
    );
    if (exists) {
      alert("Cette règle existe déjà.");
      return;
    }
    const newExcl: ExclusionRule = {
      agent1: exclGlobalA1,
      agent2: exclGlobalA2,
      isStrict: exclIsStrict,
      days: exclDays
    };
    onUpdateConfig({ ...config, EXCLUSIONS: [...current, newExcl] });
    setExclGlobalA1("");
    setExclGlobalA2("");
    setExclDays([]);
    setExclIsStrict(true);
  };

  const handleDeleteExclusion = (index: number) => {
    const list = [...(config.EXCLUSIONS || [])];
    list.splice(index, 1);
    onUpdateConfig({ ...config, EXCLUSIONS: list });
  };

  const toggleDayExclusion = (dayId: number) => {
    if (exclDays.includes(dayId)) {
      setExclDays(exclDays.filter(d => d !== dayId));
    } else {
      setExclDays([...exclDays, dayId].sort((a, b) => a - b));
    }
  };

  // Vacations
  const handleTimeChange = (code: string, field: 'debut' | 'fin', valStr: string) => {
    const dec = timeToDecimal(valStr);
    onUpdateConfig({
      ...config,
      VACATIONS: {
        ...config.VACATIONS,
        [code]: {
          ...config.VACATIONS[code],
          [field]: dec
        }
      }
    });
  };

  const handleAddVacation = () => {
    const code = newVacCode.trim().toUpperCase();
    if (!code) return;
    if (config.VACATIONS[code]) {
      alert(`La vacation "${code}" existe déjà !`);
      return;
    }
    onUpdateConfig({
      ...config,
      VACATIONS: {
        ...config.VACATIONS,
        [code]: {
          debut: timeToDecimal(newVacStart),
          fin: timeToDecimal(newVacEnd)
        }
      }
    });
    setNewVacCode("");
  };

  const handleDeleteVacation = (code: string) => {
    if (!window.confirm(`Supprimer la vacation "${code}" ?`)) return;
    const v = { ...config.VACATIONS };
    delete v[code];
    onUpdateConfig({ ...config, VACATIONS: v });
  };

  // Filtrage contrôleurs
  const filteredControllers = config.CONTROLEURS.filter(c => {
    if (searchQuery && !c.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    const isBureau = (config.CONTROLLERS_AFFECTES_BUREAU || []).includes(c);
    const rate = (config.AGENT_WORK_RATES && config.AGENT_WORK_RATES[c]) || 100;
    const agentCycles = (config.CYCLES || {})[c];
    const hasCycles = (agentCycles?.OR?.length || 0) > 0 || (agentCycles?.ARGENT?.length || 0) > 0;

    if (filterRole === 'bureau') return isBureau;
    if (filterRole === 'ops') return !isBureau;
    if (filterRole === 'parttime') return rate < 100;
    if (filterRole === 'cycles') return hasCycles;
    return true;
  });

  // Statistiques
  const nbTotal = config.CONTROLEURS.length;
  const nbBureau = (config.CONTROLLERS_AFFECTES_BUREAU || []).length;
  const nbOps = nbTotal - nbBureau;
  const nbPartTime = Object.values(config.AGENT_WORK_RATES || {}).filter(r => r < 100).length;
  const nbWithCycles = Object.keys(config.CYCLES || {}).filter(c => {
    const cyc = config.CYCLES?.[c];
    return (cyc?.OR?.length || 0) > 0 || (cyc?.ARGENT?.length || 0) > 0;
  }).length;
  const nbExclusions = (config.EXCLUSIONS || []).length;

  // Navigation vers l'agent précédent / suivant en mode fiche détaillée
  const currentAgentIndex = config.CONTROLEURS.indexOf(selectedAgent);
  const handleSelectPrevAgent = () => {
    if (currentAgentIndex > 0) setSelectedAgent(config.CONTROLEURS[currentAgentIndex - 1]);
  };
  const handleSelectNextAgent = () => {
    if (currentAgentIndex < config.CONTROLEURS.length - 1) setSelectedAgent(config.CONTROLEURS[currentAgentIndex + 1]);
  };

  // Réglages de l'agent actuellement sélectionné pour la vue détaillée
  const activeAgentCycles = (config.CYCLES || {})[selectedAgent] || { OR: [], ARGENT: [] };
  const activeAgentIsBureau = (config.CONTROLLERS_AFFECTES_BUREAU || []).includes(selectedAgent);
  const activeAgentIsParite = (config.CONTROLLERS_PARITE_STRICTE || []).includes(selectedAgent);
  const activeAgentIsTriplet = (config.CONTROLLERS_TRIPLET || []).includes(selectedAgent);
  const activeAgentIsTripletStrict = (config.CONTROLLERS_TRIPLET_STRICTE || []).includes(selectedAgent);
  const activeAgentRate = (config.AGENT_WORK_RATES && config.AGENT_WORK_RATES[selectedAgent]) !== undefined
    ? config.AGENT_WORK_RATES[selectedAgent]
    : 100;
  const activeAgentBalance = (config.AGENT_BALANCES && config.AGENT_BALANCES[selectedAgent]) || 0;
  const activeAgentExclusions = (config.EXCLUSIONS || []).filter(e => e.agent1 === selectedAgent || e.agent2 === selectedAgent);

  return (
    <div style={containerStyle}>
      {/* BARRE DE SOUS-ONGLETS CONFIG */}
      <div style={navBarStyle}>
        <div style={navTabsGroupStyle}>
          <button
            style={activeTab === 'controllers' ? activeNavTabStyle : navTabStyle}
            onClick={() => setActiveTab('controllers')}
          >
            👥 Contrôleurs ({nbTotal})
          </button>
          <button
            style={activeTab === 'exclusions' ? activeNavTabStyle : navTabStyle}
            onClick={() => setActiveTab('exclusions')}
          >
            ⚡ Incompatibilités ({nbExclusions})
          </button>
          <button
            style={activeTab === 'vacations' ? activeNavTabStyle : navTabStyle}
            onClick={() => setActiveTab('vacations')}
          >
            🕒 Vacations & Horaires ({shifts.length})
          </button>
          <button
            style={activeTab === 'contrat' ? activeNavTabStyle : navTabStyle}
            onClick={() => setActiveTab('contrat')}
          >
            ⚖️ Règles RH & Solveur
          </button>
          <button
            style={activeTab === 'files' ? activeNavTabStyle : navTabStyle}
            onClick={() => setActiveTab('files')}
          >
            💾 Fichiers & Sync
          </button>
        </div>

        {/* BOUTONS ACTIONS RAPIDES */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={handleAddAgent} style={primaryActionBtnStyle}>
            + Nouveau Contrôleur
          </button>
          <button onClick={onExportConfig} style={secondaryActionBtnStyle} title="Télécharger la configuration en JSON">
            ⬇️ Exporter JSON
          </button>
          <label style={{ ...secondaryActionBtnStyle, cursor: 'pointer', margin: 0 }}>
            ⬆️ Importer JSON
            <input type="file" accept=".json" onChange={onImportConfig} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      {/* ============================================================ */}
      {/* ONGLET 1 : CONTRÔLEURS                                        */}
      {/* ============================================================ */}
      {activeTab === 'controllers' && (
        <div style={tabContentStyle}>
          {/* BANDEAU STATISTIQUES ET FILTRES */}
          <div style={statsBarStyle}>
            <div style={statsChipsContainerStyle}>
              <div
                style={filterRole === 'all' ? activeFilterChipStyle : filterChipStyle}
                onClick={() => setFilterRole('all')}
              >
                <span>Tous</span>
                <span style={chipBadgeStyle}>{nbTotal}</span>
              </div>
              <div
                style={filterRole === 'ops' ? activeFilterChipStyle : filterChipStyle}
                onClick={() => setFilterRole('ops')}
              >
                <span>✈️ Opérationnels</span>
                <span style={chipBadgeStyle}>{nbOps}</span>
              </div>
              <div
                style={filterRole === 'bureau' ? activeFilterChipStyle : filterChipStyle}
                onClick={() => setFilterRole('bureau')}
              >
                <span>🏢 Bureau</span>
                <span style={chipBadgeStyle}>{nbBureau}</span>
              </div>
              <div
                style={filterRole === 'parttime' ? activeFilterChipStyle : filterChipStyle}
                onClick={() => setFilterRole('parttime')}
              >
                <span>⏳ Temps partiel</span>
                <span style={chipBadgeStyle}>{nbPartTime}</span>
              </div>
              <div
                style={filterRole === 'cycles' ? activeFilterChipStyle : filterChipStyle}
                onClick={() => setFilterRole('cycles')}
              >
                <span>🔄 Avec cycles</span>
                <span style={chipBadgeStyle}>{nbWithCycles}</span>
              </div>
            </div>

            {/* RECHERCHE ET BASCULE DE VUE */}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  placeholder="🔍 Filtrer par trigramme..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={searchInputStyle}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} style={clearSearchBtnStyle}>×</button>
                )}
              </div>

              <div style={viewToggleContainerStyle}>
                <button
                  style={viewMode === 'table' ? activeToggleBtnStyle : toggleBtnStyle}
                  onClick={() => setViewMode('table')}
                  title="Vue d'ensemble : tableau comparatif complet de tous les contrôleurs"
                >
                  📊 Tableau Récapitulatif
                </button>
                <button
                  style={viewMode === 'detail' ? activeToggleBtnStyle : toggleBtnStyle}
                  onClick={() => {
                    if (!selectedAgent && config.CONTROLEURS.length > 0) {
                      setSelectedAgent(config.CONTROLEURS[0]);
                    }
                    setViewMode('detail');
                  }}
                  title="Fiche détaillée : tous les réglages approfondis d'un contrôleur"
                >
                  👤 Fiche Détaillée
                </button>
              </div>
            </div>
          </div>

          {/* ---------------------------------------------------------- */}
          {/* VUE 1 : TABLEAU RÉCAPITULATIF COMPLET DE TOUS LES CONTRÔLEURS */}
          {/* ---------------------------------------------------------- */}
          {viewMode === 'table' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '15px 25px' }}>
              <div style={tableContainerStyle}>
                <table style={tableStyle}>
                  <thead>
                    <tr style={theadRowStyle}>
                      <th style={{ ...thStyle, width: '50px', textAlign: 'center' }}>Ordre</th>
                      <th style={{ ...thStyle, minWidth: '120px' }}>Contrôleur</th>
                      <th style={{ ...thStyle, minWidth: '130px' }}>Affectation</th>
                      <th style={{ ...thStyle, minWidth: '100px', textAlign: 'center' }}>Quotité</th>
                      <th style={{ ...thStyle, minWidth: '100px', textAlign: 'center' }}>Parité Stricte</th>
                      <th style={{ ...thStyle, minWidth: '100px', textAlign: 'center' }}>Triplet</th>
                      <th style={{ ...thStyle, minWidth: '110px', textAlign: 'center' }}>Solde Vacations</th>
                      <th style={{ ...thStyle, minWidth: '160px' }}>Cycles OR 🥇</th>
                      <th style={{ ...thStyle, minWidth: '160px' }}>Cycles ARGENT 🥈</th>
                      <th style={{ ...thStyle, minWidth: '140px' }}>Incompatibilités ⚡</th>
                      <th style={{ ...thStyle, width: '130px', textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredControllers.length === 0 ? (
                      <tr>
                        <td colSpan={11} style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>
                          Aucun contrôleur ne correspond aux critères de recherche.
                        </td>
                      </tr>
                    ) : (
                      filteredControllers.map((agent) => {
                        const originalIndex = config.CONTROLEURS.indexOf(agent);
                        const isBureau = (config.CONTROLLERS_AFFECTES_BUREAU || []).includes(agent);
                        const isParite = (config.CONTROLLERS_PARITE_STRICTE || []).includes(agent);
                        const isTriplet = (config.CONTROLLERS_TRIPLET || []).includes(agent);
                        const isTripletStrict = (config.CONTROLLERS_TRIPLET_STRICTE || []).includes(agent);
                        const rate = (config.AGENT_WORK_RATES && config.AGENT_WORK_RATES[agent]) !== undefined
                          ? config.AGENT_WORK_RATES[agent]
                          : 100;
                        const balance = (config.AGENT_BALANCES && config.AGENT_BALANCES[agent]) || 0;
                        const agentCycles = (config.CYCLES || {})[agent] || { OR: [], ARGENT: [] };
                        const orList = agentCycles.OR || [];
                        const agList = agentCycles.ARGENT || [];
                        const agentExclusions = (config.EXCLUSIONS || []).filter(e => e.agent1 === agent || e.agent2 === agent);

                        return (
                          <tr key={agent} style={trStyle}>
                            {/* ORDRE & REORDER */}
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 1 }}>
                                <button
                                  onClick={() => handleMoveAgent(originalIndex, 'UP')}
                                  disabled={originalIndex === 0}
                                  style={{
                                    border: 'none', background: 'none', cursor: originalIndex === 0 ? 'default' : 'pointer',
                                    fontSize: 9, padding: 0, opacity: originalIndex === 0 ? 0.2 : 0.8
                                  }}
                                  title="Monter"
                                >
                                  ▲
                                </button>
                                <button
                                  onClick={() => handleMoveAgent(originalIndex, 'DOWN')}
                                  disabled={originalIndex === config.CONTROLEURS.length - 1}
                                  style={{
                                    border: 'none', background: 'none', cursor: originalIndex === config.CONTROLEURS.length - 1 ? 'default' : 'pointer',
                                    fontSize: 9, padding: 0, opacity: originalIndex === config.CONTROLEURS.length - 1 ? 0.2 : 0.8
                                  }}
                                  title="Descendre"
                                >
                                  ▼
                                </button>
                              </div>
                            </td>

                            {/* NOM / TRIGRAMME */}
                            <td style={tdStyle}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span
                                  onClick={() => { setSelectedAgent(agent); setViewMode('detail'); }}
                                  style={agentNameLinkStyle}
                                  title="Cliquer pour ouvrir la fiche complète"
                                >
                                  {agent}
                                </span>
                                <button
                                  onClick={() => handleRenameAgent(agent)}
                                  style={miniIconBtnStyle}
                                  title="Renommer ce contrôleur"
                                >
                                  ✏️
                                </button>
                              </div>
                            </td>

                            {/* AFFECTATION (BUREAU VS OPERATIONNEL) */}
                            <td style={tdStyle}>
                              <button
                                onClick={() => handleToggleBureau(agent)}
                                style={isBureau ? bureauActiveBadgeStyle : opsActiveBadgeStyle}
                                title={isBureau ? "Cliquez pour passer en Opérationnel" : "Cliquez pour passer en Bureau"}
                              >
                                {isBureau ? "🏢 Bureau" : "✈️ Opérationnel"}
                              </button>
                            </td>

                            {/* QUOTITÉ / TAUX */}
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <select
                                value={rate}
                                onChange={e => handleSetRate(agent, parseInt(e.target.value))}
                                style={{
                                  ...selectCompactStyle,
                                  fontWeight: 'bold',
                                  color: rate < 100 ? '#dc2626' : '#15803d',
                                  backgroundColor: rate < 100 ? '#fef2f2' : '#f0fdf4'
                                }}
                              >
                                <option value={100}>100%</option>
                                <option value={90}>90%</option>
                                <option value={80}>80%</option>
                                <option value={75}>75%</option>
                                <option value={50}>50%</option>
                              </select>
                            </td>

                            {/* PARITÉ STRICTE */}
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <button
                                onClick={() => handleToggleParite(agent)}
                                style={isParite ? pariteOnBadgeStyle : pariteOffBadgeStyle}
                                title="Alternance stricte des shifts"
                              >
                                {isParite ? "✓ Oui" : "— Non"}
                              </button>
                            </td>

                            {/* TRIPLET / TRIPLET STRICTE */}
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <button
                                onClick={() => handleCycleTriplet(agent)}
                                style={isTripletStrict ? tripletStrictBadgeStyle : isTriplet ? pariteOnBadgeStyle : pariteOffBadgeStyle}
                                title="Blocs de 3 jours travaillés. Cliquer pour passer : Non → Triplet (préférence) → Stricte (obligatoire) → Non"
                              >
                                {isTripletStrict ? "✓ Stricte" : isTriplet ? "✓ Oui" : "— Non"}
                              </button>
                            </td>

                            {/* SOLDE / BALANCE */}
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <button
                                  onClick={() => handleSetBalance(agent, -1)}
                                  style={stepperBtnStyle}
                                  title="Diminuer la cible de 1 vacation"
                                >
                                  -
                                </button>
                                <span style={{
                                  minWidth: 26, textAlign: 'center', fontWeight: 'bold', fontSize: 12,
                                  color: balance > 0 ? '#16a34a' : balance < 0 ? '#dc2626' : '#64748b'
                                }}>
                                  {balance > 0 ? `+${balance}` : balance}
                                </span>
                                <button
                                  onClick={() => handleSetBalance(agent, 1)}
                                  style={stepperBtnStyle}
                                  title="Augmenter la cible de 1 vacation"
                                >
                                  +
                                </button>
                              </div>
                            </td>

                            {/* CYCLES OR */}
                            <td style={tdStyle}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                                {orList.length === 0 ? (
                                  <span style={{ color: '#cbd5e1', fontSize: 11 }}>—</span>
                                ) : (
                                  orList.map((p: string[], idx: number) => (
                                    <span key={idx} style={goldTagStyle}>
                                      {p[0]}➔{p[1]}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>

                            {/* CYCLES ARGENT */}
                            <td style={tdStyle}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                                {agList.length === 0 ? (
                                  <span style={{ color: '#cbd5e1', fontSize: 11 }}>—</span>
                                ) : (
                                  agList.map((p: string[], idx: number) => (
                                    <span key={idx} style={silverTagStyle}>
                                      {p[0]}➔{p[1]}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>

                            {/* INCOMPATIBILITÉS */}
                            <td style={tdStyle}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                                {agentExclusions.length === 0 ? (
                                  <span style={{ color: '#cbd5e1', fontSize: 11 }}>—</span>
                                ) : (
                                  agentExclusions.map((ex, idx) => {
                                    const other = ex.agent1 === agent ? ex.agent2 : ex.agent1;
                                    return (
                                      <span
                                        key={idx}
                                        style={ex.isStrict ? exclStrictBadgeStyle : exclSoftBadgeStyle}
                                        title={`${other} (${ex.isStrict ? 'Strict' : 'Souple'}${ex.days.length > 0 ? ` - ${ex.days.length}j` : ''})`}
                                      >
                                        ⚡ {other}
                                      </span>
                                    );
                                  })
                                )}
                              </div>
                            </td>

                            {/* ACTIONS */}
                            <td style={{ ...tdStyle, textAlign: 'center' }}>
                              <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                                <button
                                  onClick={() => { setSelectedAgent(agent); setViewMode('detail'); }}
                                  style={configBtnStyle}
                                  title="Configurer en détail ce contrôleur"
                                >
                                  ⚙️ Éditer
                                </button>
                                <button
                                  onClick={() => handleDeleteAgent(agent)}
                                  style={deleteIconBtnStyle}
                                  title="Supprimer ce contrôleur"
                                >
                                  🗑️
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------- */}
          {/* VUE 2 : FICHE DÉTAILLÉE PAR CONTRÔLEUR                     */}
          {/* ---------------------------------------------------------- */}
          {viewMode === 'detail' && (
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              {/* LISTE DE SÉLECTION GAUCHE */}
              <div style={detailSidebarStyle}>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0', background: 'white' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 8 }}>
                    Choisir un contrôleur ({config.CONTROLEURS.length})
                  </div>
                  <button
                    onClick={() => setViewMode('table')}
                    style={backToTableBtnStyle}
                  >
                    ← Revenir au tableau global
                  </button>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
                  {config.CONTROLEURS.map((c) => {
                    const isSelected = selectedAgent === c;
                    const isBureau = (config.CONTROLLERS_AFFECTES_BUREAU || []).includes(c);
                    const rate = (config.AGENT_WORK_RATES && config.AGENT_WORK_RATES[c]) || 100;
                    return (
                      <div
                        key={c}
                        onClick={() => setSelectedAgent(c)}
                        style={isSelected ? selectedAgentItemStyle : agentItemStyle}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 700 }}>{c}</span>
                          {isBureau && <span style={miniBureauBadgeStyle}>Bureau</span>}
                          {rate < 100 && <span style={miniRateBadgeStyle}>{rate}%</span>}
                        </div>
                        {isSelected && <span style={{ color: '#2563eb', fontWeight: 'bold' }}>➔</span>}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* CONTENU FICHE DÉTAILLÉE DU CONTRÔLEUR SÉLECTIONNÉ */}
              <div style={detailContentStyle}>
                {!selectedAgent ? (
                  <div style={{ textAlign: 'center', padding: 60, color: '#94a3b8' }}>
                    Sélectionnez un contrôleur à gauche pour voir et modifier sa fiche.
                  </div>
                ) : (
                  <div>
                    {/* EN-TÊTE DE LA FICHE */}
                    <div style={detailHeaderStyle}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={avatarStyle}>{selectedAgent.slice(0, 3)}</div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <h2 style={{ margin: 0, color: '#0f172a', fontSize: 22 }}>
                              Contrôleur : <span style={{ color: '#2563eb' }}>{selectedAgent}</span>
                            </h2>
                            <button
                              onClick={() => handleRenameAgent(selectedAgent)}
                              style={smallActionBtnStyle}
                              title="Renommer ce trigramme"
                            >
                              ✏️ Renommer
                            </button>
                            <button
                              onClick={() => handleDeleteAgent(selectedAgent)}
                              style={smallDeleteBtnStyle}
                              title="Supprimer ce contrôleur"
                            >
                              🗑️ Supprimer
                            </button>
                          </div>
                          <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                            {activeAgentIsBureau ? '🏢 Affecté Bureau' : '✈️ Opérationnel'} • Quotité : {activeAgentRate}% • Solde : {activeAgentBalance > 0 ? `+${activeAgentBalance}` : activeAgentBalance} vac
                          </div>
                        </div>
                      </div>

                      {/* NAVIGATION PRÉCÉDENT / SUIVANT */}
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button
                          onClick={handleSelectPrevAgent}
                          disabled={currentAgentIndex <= 0}
                          style={navArrowBtnStyle}
                          title="Contrôleur précédent"
                        >
                          ◀ Précédent
                        </button>
                        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                          {currentAgentIndex + 1} / {config.CONTROLEURS.length}
                        </span>
                        <button
                          onClick={handleSelectNextAgent}
                          disabled={currentAgentIndex >= config.CONTROLEURS.length - 1}
                          style={navArrowBtnStyle}
                          title="Contrôleur suivant"
                        >
                          Suivant ▶
                        </button>
                      </div>
                    </div>

                    {/* GRILLE DES 3 BLOCS DE RÉGLAGES */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 25 }}>
                      {/* BLOC 1 : STATUT RH & CHARGE DE TRAVAIL */}
                      <div style={cardStyle}>
                        <div style={cardHeaderStyle}>
                          <h3 style={cardTitleStyle}>📌 Statut & Affectation RH</h3>
                          <span style={{ fontSize: 11, color: '#64748b' }}>Règles individuelles</span>
                        </div>

                        {/* COMMUTATEUR BUREAU VS OPERATIONNEL */}
                        <div style={formRowStyle}>
                          <label style={formLabelStyle}>
                            Rôle & Affectation :
                            <span style={formHintStyle}>Les agents bureau ne sont pas planifiés en opérationnel sans demande.</span>
                          </label>
                          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                            <button
                              onClick={() => { if (activeAgentIsBureau) handleToggleBureau(selectedAgent); }}
                              style={!activeAgentIsBureau ? selectedRoleBtnStyle : roleBtnStyle}
                            >
                              ✈️ Opérationnel
                            </button>
                            <button
                              onClick={() => { if (!activeAgentIsBureau) handleToggleBureau(selectedAgent); }}
                              style={activeAgentIsBureau ? selectedRoleBtnStyle : roleBtnStyle}
                            >
                              🏢 Affecté Bureau
                            </button>
                          </div>
                        </div>

                        {/* QUOTITÉ / TEMPS DE TRAVAIL */}
                        <div style={formRowStyle}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label style={formLabelStyle}>
                              Quotité de travail :
                              <span style={formHintStyle}>Ajuste proportionnellement le temps max hebdo et la cible de vacations.</span>
                            </label>
                            <span style={{ fontWeight: 700, fontSize: 15, color: activeAgentRate < 100 ? '#dc2626' : '#15803d' }}>
                              {activeAgentRate}%
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                            {[100, 90, 80, 75, 50].map(pct => (
                              <button
                                key={pct}
                                onClick={() => handleSetRate(selectedAgent, pct)}
                                style={activeAgentRate === pct ? activePresetBtnStyle : presetBtnStyle}
                              >
                                {pct}%
                              </button>
                            ))}
                            <input
                              type="number"
                              min="10"
                              max="100"
                              value={activeAgentRate}
                              onChange={e => handleSetRate(selectedAgent, parseInt(e.target.value) || 100)}
                              style={customRateInputStyle}
                              title="Taux personnalisé en %"
                            />
                          </div>
                        </div>

                        {/* PARITÉ STRICTE */}
                        <div style={formRowStyle}>
                          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={activeAgentIsParite}
                              onChange={() => handleToggleParite(selectedAgent)}
                              style={{ width: 18, height: 18, marginTop: 2, cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                                Parité Stricte (Alternance obligatoire)
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                Force l'agent à respecter une alternance stricte entre travail et repos (ex: 2j travaillés max par cycle).
                              </div>
                            </div>
                          </label>
                        </div>

                        {/* TRIPLET */}
                        <div style={formRowStyle}>
                          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={activeAgentIsTriplet}
                              onChange={() => handleToggleRythme(selectedAgent, 'CONTROLLERS_TRIPLET')}
                              style={{ width: 18, height: 18, marginTop: 2, cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                                Triplet (Blocs de 3 jours privilégiés)
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                Le solveur favorise des blocs de 3 jours travaillés suivis de repos, sans l'imposer (pénalité si non respecté).
                              </div>
                            </div>
                          </label>
                        </div>

                        {/* TRIPLET STRICTE */}
                        <div style={formRowStyle}>
                          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={activeAgentIsTripletStrict}
                              onChange={() => handleToggleRythme(selectedAgent, 'CONTROLLERS_TRIPLET_STRICTE')}
                              style={{ width: 18, height: 18, marginTop: 2, cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                                Triplet Stricte (Blocs de 3 obligatoires)
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                Force l'agent à travailler par blocs de 3 jours consécutifs (3 ou 6) entre deux repos. Exclusif avec la Parité Stricte.
                              </div>
                            </div>
                          </label>
                        </div>

                        {/* RELIQUAT / BALANCE D'HEURES */}
                        <div style={formRowStyle}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                                Solde de Vacations (Report / Balance) :
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                Décalage ajouté ou retiré au quota individuel de vacations cibles.
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                onClick={() => handleSetBalance(selectedAgent, -1)}
                                style={stepperLargeBtnStyle}
                              >
                                -1
                              </button>
                              <span style={{
                                minWidth: 40, textAlign: 'center', fontSize: 16, fontWeight: 800,
                                color: activeAgentBalance > 0 ? '#16a34a' : activeAgentBalance < 0 ? '#dc2626' : '#475569'
                              }}>
                                {activeAgentBalance > 0 ? `+${activeAgentBalance}` : activeAgentBalance}
                              </span>
                              <button
                                onClick={() => handleSetBalance(selectedAgent, 1)}
                                style={stepperLargeBtnStyle}
                              >
                                +1
                              </button>
                              {activeAgentBalance !== 0 && (
                                <button
                                  onClick={() => handleSetBalance(selectedAgent, 0, true)}
                                  style={resetBalanceBtnStyle}
                                  title="Remettre le solde à zéro"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* BLOC 2 : INCOMPATIBILITÉS DE CET AGENT */}
                      <div style={cardStyle}>
                        <div style={cardHeaderStyle}>
                          <h3 style={cardTitleStyle}>⚡ Incompatibilités (Recouvrement)</h3>
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            {activeAgentExclusions.length} règle{activeAgentExclusions.length > 1 ? 's' : ''}
                          </span>
                        </div>

                        <p style={{ fontSize: 12, color: '#64748b', marginTop: 0, marginBottom: 12 }}>
                          Agents avec lesquels <strong>{selectedAgent}</strong> ne doit pas être planifié en même temps sur des vacations qui se chevauchent.
                        </p>

                        {/* LISTE DES RÈGLES EXISTANTES POUR CET AGENT */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16, maxHeight: 180, overflowY: 'auto' }}>
                          {activeAgentExclusions.length === 0 ? (
                            <div style={{ padding: 12, background: '#f8fafc', borderRadius: 6, fontSize: 12, color: '#94a3b8', fontStyle: 'italic', textAlign: 'center' }}>
                              Aucune incompatibilité configurée pour {selectedAgent}.
                            </div>
                          ) : (
                            activeAgentExclusions.map((ex, idx) => {
                              const partner = ex.agent1 === selectedAgent ? ex.agent2 : ex.agent1;
                              const globalIndex = (config.EXCLUSIONS || []).findIndex(e => e === ex);
                              return (
                                <div key={idx} style={exclRowStyle(ex.isStrict)}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontWeight: 800, color: '#1e293b' }}>⚡ {partner}</span>
                                    <span style={ex.isStrict ? exclStrictTagStyle : exclSoftTagStyle}>
                                      {ex.isStrict ? 'STRICTE (Interdit)' : 'SOUPLE (Pénalité)'}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: 11, color: '#64748b' }}>
                                    {ex.days.length === 0 ? "Tous les jours" : "Jours : " + ex.days.map(d => JOURS_SEMAINE.find(j => j.id === d)?.label || d).join(', ')}
                                  </div>
                                  <button
                                    onClick={() => handleDeleteExclusion(globalIndex)}
                                    style={smallDeleteBtnStyle}
                                    title="Supprimer cette règle"
                                  >
                                    Supprimer
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* FORMULAIRE RAPIDE D'AJOUT D'INCOMPATIBILITÉ POUR CET AGENT */}
                        <div style={addExclFormBoxStyle}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8 }}>
                            + Ajouter une incompatibilité pour {selectedAgent} :
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <select
                              value={exclPartner}
                              onChange={e => setExclPartner(e.target.value)}
                              style={selectStyle}
                            >
                              <option value="">Sélectionner un binôme...</option>
                              {config.CONTROLEURS.filter(c => c !== selectedAgent).map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>

                            <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={exclIsStrict}
                                onChange={e => setExclIsStrict(e.target.checked)}
                              />
                              <span style={{ color: exclIsStrict ? '#dc2626' : '#d97706' }}>
                                {exclIsStrict ? 'Stricte' : 'Souple'}
                              </span>
                            </label>

                            <div style={{ display: 'flex', gap: 2 }}>
                              {JOURS_SEMAINE.map(j => (
                                <button
                                  key={j.id}
                                  type="button"
                                  onClick={() => toggleDayExclusion(j.id)}
                                  style={exclDays.includes(j.id) ? dayBadgeSelectedStyle : dayBadgeStyle}
                                >
                                  {j.label}
                                </button>
                              ))}
                            </div>

                            <button
                              onClick={() => handleAddExclusionForAgent(selectedAgent)}
                              style={addMiniBtnStyle}
                            >
                              Ajouter
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* BLOC 3 : CYCLES ET ENCHAÎNEMENTS DE VACATIONS */}
                    <div style={cardStyle}>
                      <div style={cardHeaderStyle}>
                        <div>
                          <h3 style={cardTitleStyle}>🔄 Habitudes de Cycles & Enchaînements de Vacations</h3>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            Configurez les séquences de vacations préférées pour {selectedAgent} (J ➔ J+1).
                          </div>
                        </div>

                        {/* MODE STRICT ET BONUS */}
                        <div style={{ display: 'flex', gap: 15, alignItems: 'center' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', background: activeAgentCycles.STRICT_MODE ? '#fee2e2' : '#f1f5f9', padding: '6px 12px', borderRadius: 6, border: activeAgentCycles.STRICT_MODE ? '1px solid #ef4444' : '1px solid #cbd5e1' }}>
                            <input
                              type="checkbox"
                              checked={activeAgentCycles.STRICT_MODE || false}
                              onChange={e => handleCycleSetting(selectedAgent, 'STRICT_MODE', e.target.checked)}
                            />
                            <div>
                              <div style={{ fontSize: 12, fontWeight: 700, color: activeAgentCycles.STRICT_MODE ? '#dc2626' : '#475569' }}>
                                Mode Strict
                              </div>
                              <div style={{ fontSize: 10, color: '#94a3b8' }}>
                                Interdit tout autre enchaînement
                              </div>
                            </div>
                          </label>

                          <div style={{ display: 'flex', gap: 8 }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: '#b45309' }}>
                              Bonus OR :
                              <input
                                type="number"
                                value={activeAgentCycles.BONUS_OR ?? 50}
                                onChange={e => handleCycleSetting(selectedAgent, 'BONUS_OR', parseInt(e.target.value) || 0)}
                                style={numberSmallInputStyle}
                              />
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, color: '#475569' }}>
                              Bonus AG :
                              <input
                                type="number"
                                value={activeAgentCycles.BONUS_ARGENT ?? 10}
                                onChange={e => handleCycleSetting(selectedAgent, 'BONUS_ARGENT', parseInt(e.target.value) || 0)}
                                style={numberSmallInputStyle}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                        {/* SÉQUENCES OR 🥇 */}
                        <div style={cycleSectionStyle('#fffbeb', '#fde68a')}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <h4 style={{ margin: 0, color: '#b45309', fontSize: 14 }}>
                              🥇 Séquences OR (Priorité Maximale)
                            </h4>
                            <span style={{ fontSize: 11, color: '#92400e', fontWeight: 600 }}>
                              {activeAgentCycles.OR?.length || 0} séquence{activeAgentCycles.OR?.length > 1 ? 's' : ''}
                            </span>
                          </div>

                          {/* FORMULAIRE AJOUT CYCLE OR */}
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                            <select
                              value={newOr1}
                              onChange={e => setNewOr1(e.target.value)}
                              style={selectStyle}
                            >
                              <option value="">Jour J...</option>
                              {shifts.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <span style={{ color: '#b45309', fontWeight: 'bold' }}>➔</span>
                            <select
                              value={newOr2}
                              onChange={e => setNewOr2(e.target.value)}
                              style={selectStyle}
                            >
                              <option value="">Jour J+1...</option>
                              {shifts.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <button
                              onClick={() => handleAddCyclePair(selectedAgent, 'OR')}
                              style={addGoldBtnStyle}
                            >
                              + Ajouter
                            </button>
                          </div>

                          {/* LISTE DES SÉQUENCES OR */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 40 }}>
                            {(!activeAgentCycles.OR || activeAgentCycles.OR.length === 0) ? (
                              <span style={{ color: '#d97706', fontSize: 12, fontStyle: 'italic' }}>
                                Aucune séquence OR définie.
                              </span>
                            ) : (
                              activeAgentCycles.OR.map((p: string[], idx: number) => (
                                <div key={idx} style={goldPillStyle}>
                                  <span>{p[0]} ➔ {p[1]}</span>
                                  <button
                                    onClick={() => handleDeleteCyclePair(selectedAgent, 'OR', idx)}
                                    style={pillDeleteBtnStyle}
                                    title="Supprimer cette séquence"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* SÉQUENCES ARGENT 🥈 */}
                        <div style={cycleSectionStyle('#f8fafc', '#cbd5e1')}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <h4 style={{ margin: 0, color: '#475569', fontSize: 14 }}>
                              🥈 Séquences ARGENT (Priorité Secondaire)
                            </h4>
                            <span style={{ fontSize: 11, color: '#475569', fontWeight: 600 }}>
                              {activeAgentCycles.ARGENT?.length || 0} séquence{activeAgentCycles.ARGENT?.length > 1 ? 's' : ''}
                            </span>
                          </div>

                          {/* FORMULAIRE AJOUT CYCLE ARGENT */}
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                            <select
                              value={newAg1}
                              onChange={e => setNewAg1(e.target.value)}
                              style={selectStyle}
                            >
                              <option value="">Jour J...</option>
                              {shifts.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <span style={{ color: '#64748b', fontWeight: 'bold' }}>➔</span>
                            <select
                              value={newAg2}
                              onChange={e => setNewAg2(e.target.value)}
                              style={selectStyle}
                            >
                              <option value="">Jour J+1...</option>
                              {shifts.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <button
                              onClick={() => handleAddCyclePair(selectedAgent, 'ARGENT')}
                              style={addSilverBtnStyle}
                            >
                              + Ajouter
                            </button>
                          </div>

                          {/* LISTE DES SÉQUENCES ARGENT */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 40 }}>
                            {(!activeAgentCycles.ARGENT || activeAgentCycles.ARGENT.length === 0) ? (
                              <span style={{ color: '#94a3b8', fontSize: 12, fontStyle: 'italic' }}>
                                Aucune séquence ARGENT définie.
                              </span>
                            ) : (
                              activeAgentCycles.ARGENT.map((p: string[], idx: number) => (
                                <div key={idx} style={silverPillStyle}>
                                  <span>{p[0]} ➔ {p[1]}</span>
                                  <button
                                    onClick={() => handleDeleteCyclePair(selectedAgent, 'ARGENT', idx)}
                                    style={pillDeleteBtnStyle}
                                    title="Supprimer cette séquence"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* ONGLET 2 : TOUTES LES INCOMPATIBILITÉS (VUE GLOBALE)         */}
      {/* ============================================================ */}
      {activeTab === 'exclusions' && (
        <div style={{ ...tabContentStyle, padding: 30, overflowY: 'auto' }}>
          <div style={{ maxWidth: 900, margin: '0 auto' }}>
            <div style={{ marginBottom: 25 }}>
              <h2 style={{ margin: 0, color: '#1e293b' }}>⚡ Incompatibilités de Recouvrement (Globales)</h2>
              <p style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>
                Définissez les binômes d'agents qui ne doivent pas être programmés en même temps sur des vacations qui se chevauchent.
              </p>
            </div>

            {/* FORMULAIRE D'AJOUT GLOBAL */}
            <div style={{ background: 'white', border: '1px solid #cbd5e1', borderRadius: 10, padding: 20, marginBottom: 25, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <h3 style={{ margin: '0 0 15px 0', fontSize: 14, color: '#334155' }}>+ Créer une nouvelle règle d'incompatibilité</h3>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={exclGlobalA1}
                  onChange={e => setExclGlobalA1(e.target.value)}
                  style={selectStyle}
                >
                  <option value="">Contrôleur 1...</option>
                  {config.CONTROLEURS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>

                <span style={{ color: '#94a3b8', fontWeight: 'bold' }}>⚡</span>

                <select
                  value={exclGlobalA2}
                  onChange={e => setExclGlobalA2(e.target.value)}
                  style={selectStyle}
                >
                  <option value="">Contrôleur 2...</option>
                  {config.CONTROLEURS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>

                <div style={{ borderLeft: '1px solid #e2e8f0', height: 28 }}></div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={exclIsStrict}
                    onChange={e => setExclIsStrict(e.target.checked)}
                  />
                  <span style={{ color: exclIsStrict ? '#dc2626' : '#d97706' }}>
                    {exclIsStrict ? 'Stricte (Interdit absolu)' : 'Souple (Pénalité solveur)'}
                  </span>
                </label>

                <div style={{ borderLeft: '1px solid #e2e8f0', height: 28 }}></div>

                <div style={{ display: 'flex', gap: 2 }}>
                  {JOURS_SEMAINE.map(j => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => toggleDayExclusion(j.id)}
                      style={exclDays.includes(j.id) ? dayBadgeSelectedStyle : dayBadgeStyle}
                    >
                      {j.label}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
                  {exclDays.length === 0 ? '(Tous les jours)' : ''}
                </span>

                <button onClick={handleAddGlobalExclusion} style={primaryActionBtnStyle}>
                  Ajouter la règle
                </button>
              </div>
            </div>

            {/* LISTE COMPLÈTE DES RÈGLES */}
            <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 10, padding: 20 }}>
              <h3 style={{ margin: '0 0 15px 0', fontSize: 14, color: '#334155' }}>
                Règles actives ({config.EXCLUSIONS?.length || 0})
              </h3>
              {(!config.EXCLUSIONS || config.EXCLUSIONS.length === 0) ? (
                <div style={{ color: '#94a3b8', textAlign: 'center', padding: 30, fontStyle: 'italic' }}>
                  Aucune incompatibilité configurée.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {config.EXCLUSIONS.map((ex, idx) => (
                    <div key={idx} style={exclRowStyle(ex.isStrict)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 160 }}>
                        <span style={{ fontWeight: 800, fontSize: 14, color: '#1e293b' }}>{ex.agent1}</span>
                        <span style={{ color: '#ef4444', fontWeight: 'bold' }}>⚡</span>
                        <span style={{ fontWeight: 800, fontSize: 14, color: '#1e293b' }}>{ex.agent2}</span>
                      </div>
                      <span style={ex.isStrict ? exclStrictTagStyle : exclSoftTagStyle}>
                        {ex.isStrict ? 'STRICTE' : 'SOUPLE'}
                      </span>
                      <div style={{ fontSize: 12, color: '#64748b', flex: 1 }}>
                        {ex.days.length === 0 ? "Tous les jours" : "Jours : " + ex.days.map(d => JOURS_SEMAINE.find(j => j.id === d)?.label || d).join(', ')}
                      </div>
                      <button
                        onClick={() => handleDeleteExclusion(idx)}
                        style={smallDeleteBtnStyle}
                      >
                        Supprimer
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ONGLET 3 : VACATIONS & HORAIRES                              */}
      {/* ============================================================ */}
      {activeTab === 'vacations' && (
        <div style={{ ...tabContentStyle, padding: 30, overflowY: 'auto' }}>
          <div style={{ maxWidth: 800, margin: '0 auto' }}>
            <div style={{ marginBottom: 20 }}>
              <h2 style={{ margin: 0, color: '#1e293b' }}>🕒 Vacations & Définitions Horaires</h2>
              <p style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>
                Codes de vacation utilisés dans le planning (M, J1, S...). Le solveur calcule automatiquement les chevauchements et les durées.
              </p>
            </div>

            {/* FORMULAIRE NOUVELLE VACATION */}
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: 15, marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#166534', display: 'block', marginBottom: 4 }}>Code Vacation</label>
                <input
                  type="text"
                  placeholder="Ex: J3"
                  value={newVacCode}
                  onChange={e => setNewVacCode(e.target.value)}
                  style={{ ...inputStyle, textTransform: 'uppercase' }}
                />
              </div>
              <div style={{ width: 120 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#166534', display: 'block', marginBottom: 4 }}>Heure Début</label>
                <input
                  type="time"
                  value={newVacStart}
                  onChange={e => setNewVacStart(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <div style={{ width: 120 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#166534', display: 'block', marginBottom: 4 }}>Heure Fin</label>
                <input
                  type="time"
                  value={newVacEnd}
                  onChange={e => setNewVacEnd(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <button onClick={handleAddVacation} style={primaryActionBtnStyle}>
                + Ajouter la vacation
              </button>
            </div>

            {/* TABLEAU DES VACATIONS */}
            <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <tr>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, color: '#64748b' }}>Code</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, color: '#64748b' }}>Début</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, color: '#64748b' }}>Fin</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, color: '#64748b' }}>Durée estimée</th>
                    <th style={{ padding: '12px 16px', width: 60, textAlign: 'center' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(config.VACATIONS || {})
                    .sort(([, a], [, b]) => a.debut - b.debut)
                    .map(([code, times]) => {
                      const duree = times.fin < times.debut ? (24 - times.debut) + times.fin : times.fin - times.debut;
                      return (
                        <tr key={code} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px 16px', fontWeight: 800, color: '#2563eb', fontSize: 15 }}>{code}</td>
                          <td style={{ padding: '12px 16px' }}>
                            <input
                              type="time"
                              value={decimalToTime(times.debut)}
                              onChange={e => handleTimeChange(code, 'debut', e.target.value)}
                              style={timeInputStyle}
                            />
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <input
                              type="time"
                              value={decimalToTime(times.fin)}
                              onChange={e => handleTimeChange(code, 'fin', e.target.value)}
                              style={timeInputStyle}
                            />
                          </td>
                          <td style={{ padding: '12px 16px', color: '#64748b', fontSize: 13, fontWeight: 600 }}>
                            {Math.floor(duree)}h{Math.round((duree - Math.floor(duree)) * 60) > 0 ? `${Math.round((duree - Math.floor(duree)) * 60)}m` : '00'}
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                            <button
                              onClick={() => handleDeleteVacation(code)}
                              style={smallDeleteBtnStyle}
                              title="Supprimer cette vacation"
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ONGLET 4 : RÈGLES RH & PARAMÈTRES DU SOLVEUR                 */}
      {/* ============================================================ */}
      {activeTab === 'contrat' && (
        <div style={{ ...tabContentStyle, padding: 30, overflowY: 'auto' }}>
          <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <h2 style={{ margin: 0, color: '#1e293b' }}>⚖️ Règles RH & Paramètres du Solveur</h2>
              <p style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>
                Contraintes légales de temps de travail, temps de repos et pondérations mathématiques.
              </p>
            </div>

            {/* CARTE 1 : TEMPS DE TRAVAIL & REPOS */}
            <div style={cardStyle}>
              <h3 style={cardTitleStyle}>⏳ Temps de Travail & Repos Légal</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 15 }}>
                <div>
                  <label style={formLabelStyle}>Max Heures / Semaine Civile (Lun-Dim)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.MAX_HOURS_WEEK_CALENDAR}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, MAX_HOURS_WEEK_CALENDAR: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Max Heures / 7 Jours Glissants</label>
                  <input
                    type="number"
                    value={config.CONTRAT.MAX_HOURS_7_ROLLING}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, MAX_HOURS_7_ROLLING: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Repos Quotidien Minimum (Heures)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.MIN_REST_HOURS}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, MIN_REST_HOURS: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Max Jours de Travail Consécutifs</label>
                  <input
                    type="number"
                    value={config.CONTRAT.MAX_CONSECUTIVE_SHIFTS}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, MAX_CONSECUTIVE_SHIFTS: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ marginTop: 15, paddingTop: 15, borderTop: '1px solid #f1f5f9' }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#1e293b', marginBottom: 6 }}>
                  Mode de Repos Consécutif (2 jours OFF)
                </label>
                <select
                  value={config.CONTRAT.REST_DAYS_MODE || (config.CONTRAT.REQUIRE_2_CONSECUTIVE_REST_DAYS !== false ? 'rolling_7' : 'none')}
                  onChange={e => {
                    const val = e.target.value;
                    onUpdateConfig({
                      ...config,
                      CONTRAT: {
                        ...config.CONTRAT,
                        REST_DAYS_MODE: val as any,
                        REQUIRE_2_CONSECUTIVE_REST_DAYS: val !== 'none'
                      }
                    });
                  }}
                  style={inputStyle}
                >
                  <option value="rolling_7">Imposer 2 jours de repos consécutifs sur 7 jours glissants</option>
                  <option value="calendar_week">Imposer 2 jours de repos consécutifs par semaine calendaire</option>
                  <option value="none">Aucune exigence de repos consécutifs</option>
                </select>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                  Garantit qu'aucun contrôleur n'a de repos morcelé sans un bloc de 2 jours OFF d'affilée selon le mode choisi.
                </div>
              </div>
            </div>

            {/* CARTE 2 : RÉGLAGES DU SOLVEUR ET OBJECTIFS */}
            <div style={cardStyle}>
              <h3 style={cardTitleStyle}>🎯 Optimisation & Solveur OR-Tools</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 15 }}>
                <div>
                  <label style={formLabelStyle}>Temps Limite de Calcul (secondes)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.SOLVER_TIME_LIMIT || 25}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, SOLVER_TIME_LIMIT: parseInt(e.target.value) || 25 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Tolérance de Cible (+/- vacations)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.MAX_SHIFT_TOLERANCE ?? 1}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, MAX_SHIFT_TOLERANCE: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Poids : Équité de charge (Lissage)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.WEIGHT_EQUITY ?? 1000}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, WEIGHT_EQUITY: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Poids : Postes Optionnels Non Couverts</label>
                  <input
                    type="number"
                    value={config.CONTRAT.WEIGHT_OPTIONAL ?? 500}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, WEIGHT_OPTIONAL: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Jour Figé (Historique)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.LOCKED_UNTIL_DAY || 0}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, LOCKED_UNTIL_DAY: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                    title="Tous les jours jusqu'à cette valeur ne seront pas touchés par le solveur"
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Buffer d'anticipation (jours après)</label>
                  <input
                    type="number"
                    value={config.CONTRAT.BUFFER_DAYS || 4}
                    onChange={e => onUpdateConfig({ ...config, CONTRAT: { ...config.CONTRAT, BUFFER_DAYS: parseInt(e.target.value) || 0 } })}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ONGLET 5 : FICHIERS & SYNCHRONISATION                        */}
      {/* ============================================================ */}
      {activeTab === 'files' && (
        <div style={{ ...tabContentStyle, padding: 30, overflowY: 'auto' }}>
          <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <h2 style={{ margin: 0, color: '#1e293b' }}>💾 Fichiers, Sauvegarde & Import</h2>
              <p style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>
                Gestion de l'export/import JSON de l'intégralité des configurations et connexion Google Sheets.
              </p>
            </div>

            {/* SAUVEGARDE & RESTAURATION JSON */}
            <div style={cardStyle}>
              <h3 style={cardTitleStyle}>📦 Fichier de Configuration Complet</h3>
              <p style={{ fontSize: 13, color: '#64748b' }}>
                Enregistrez tous vos réglages (contrôleurs, quotités, parité, triplet, cycles, exclusions, vacations, contrats) dans un fichier <code>.json</code> pour le réutiliser plus tard ou le partager.
              </p>
              <div style={{ display: 'flex', gap: 12, marginTop: 15 }}>
                <button onClick={onExportConfig} style={primaryActionBtnStyle}>
                  ⬇️ Télécharger tds_config_{year}.json
                </button>
                <label style={{ ...secondaryActionBtnStyle, cursor: 'pointer', margin: 0 }}>
                  ⬆️ Charger un fichier de configuration
                  <input type="file" accept=".json" onChange={onImportConfig} style={{ display: 'none' }} />
                </label>
              </div>
            </div>

            {/* PÉRIODE DE TRAVAIL & ANNÉE */}
            <div style={cardStyle}>
              <h3 style={cardTitleStyle}>📅 Période Calendaire</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 15, marginTop: 15 }}>
                <div>
                  <label style={formLabelStyle}>Année</label>
                  <input
                    type="number"
                    value={year}
                    onChange={e => onYearChange(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Jour Début (1 à 365)</label>
                  <input
                    type="number"
                    value={startDay}
                    onChange={e => onStartDayChange(Number(e.target.value))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={formLabelStyle}>Jour Fin (1 à 365)</label>
                  <input
                    type="number"
                    value={endDay}
                    onChange={e => onEndDayChange(Number(e.target.value))}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>

            {/* SOURCE GOOGLE SHEET */}
            {onUrlChange && (
              <div style={cardStyle}>
                <h3 style={cardTitleStyle}>📗 Source Google Sheet (Désidérata)</h3>
                <div style={{ marginTop: 10 }}>
                  <label style={formLabelStyle}>URL publique du document Google Sheets :</label>
                  <input
                    type="text"
                    value={config.SHEET_URL || ""}
                    onChange={e => onUrlChange(e.target.value)}
                    style={{ ...inputStyle, marginTop: 6 }}
                  />
                </div>
                {onImportSheet && (
                  <div style={{ marginTop: 12 }}>
                    <button onClick={onImportSheet} style={secondaryActionBtnStyle}>
                      📥 Importer les désidérata depuis ce lien
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ==========================================
// STYLES CSS-IN-JS
// ==========================================

const containerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  backgroundColor: '#f8fafc',
  overflow: 'hidden'
};

const navBarStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '0 25px',
  background: 'white',
  borderBottom: '1px solid #e2e8f0',
  flexShrink: 0
};

const navTabsGroupStyle: React.CSSProperties = {
  display: 'flex',
  gap: 4
};

const navTabStyle: React.CSSProperties = {
  padding: '14px 16px',
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: 13,
  color: '#64748b',
  borderBottom: '3px solid transparent',
  transition: 'all 0.15s'
};

const activeNavTabStyle: React.CSSProperties = {
  ...navTabStyle,
  color: '#2563eb',
  borderBottom: '3px solid #2563eb'
};

const tabContentStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden'
};

const statsBarStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '12px 25px',
  background: 'white',
  borderBottom: '1px solid #e2e8f0',
  flexWrap: 'wrap',
  gap: 12
};

const statsChipsContainerStyle: React.CSSProperties = {
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap'
};

const filterChipStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '5px 10px',
  borderRadius: 20,
  background: '#f1f5f9',
  color: '#475569',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  border: '1px solid transparent',
  transition: 'all 0.15s'
};

const activeFilterChipStyle: React.CSSProperties = {
  ...filterChipStyle,
  background: '#eff6ff',
  color: '#2563eb',
  border: '1px solid #bfdbfe'
};

const chipBadgeStyle: React.CSSProperties = {
  background: 'white',
  padding: '1px 6px',
  borderRadius: 10,
  fontSize: 11,
  fontWeight: 700
};

const searchInputStyle: React.CSSProperties = {
  padding: '7px 28px 7px 10px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  width: 180,
  outline: 'none'
};

const clearSearchBtnStyle: React.CSSProperties = {
  position: 'absolute',
  right: 8,
  top: '50%',
  transform: 'translateY(-50%)',
  background: 'none',
  border: 'none',
  color: '#94a3b8',
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: 'bold',
  padding: 0
};

const viewToggleContainerStyle: React.CSSProperties = {
  display: 'flex',
  background: '#f1f5f9',
  padding: 3,
  borderRadius: 8
};

const toggleBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  border: 'none',
  background: 'transparent',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 600,
  color: '#64748b',
  cursor: 'pointer'
};

const activeToggleBtnStyle: React.CSSProperties = {
  ...toggleBtnStyle,
  background: 'white',
  color: '#2563eb',
  boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
};

// TABLE STYLES
const tableContainerStyle: React.CSSProperties = {
  background: 'white',
  borderRadius: 10,
  border: '1px solid #e2e8f0',
  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  overflow: 'hidden'
};

const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  textAlign: 'left'
};

const theadRowStyle: React.CSSProperties = {
  background: '#f8fafc',
  borderBottom: '2px solid #e2e8f0'
};

const thStyle: React.CSSProperties = {
  padding: '12px 14px',
  fontSize: 11,
  fontWeight: 700,
  color: '#64748b',
  textTransform: 'uppercase',
  letterSpacing: 0.5
};

const trStyle: React.CSSProperties = {
  borderBottom: '1px solid #f1f5f9',
  transition: 'background 0.1s'
};

const tdStyle: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: 12,
  color: '#334155',
  verticalAlign: 'middle'
};

const agentNameLinkStyle: React.CSSProperties = {
  fontWeight: 800,
  fontSize: 13,
  color: '#2563eb',
  cursor: 'pointer',
  padding: '2px 6px',
  borderRadius: 4,
  background: '#eff6ff'
};

// BADGES & BUTTONS
const bureauActiveBadgeStyle: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 12,
  border: '1px solid #bfdbfe',
  background: '#eff6ff',
  color: '#1d4ed8',
  fontWeight: 700,
  fontSize: 11,
  cursor: 'pointer'
};

const opsActiveBadgeStyle: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 12,
  border: '1px solid #bbf7d0',
  background: '#f0fdf4',
  color: '#15803d',
  fontWeight: 700,
  fontSize: 11,
  cursor: 'pointer'
};

const pariteOnBadgeStyle: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 12,
  border: '1px solid #a7f3d0',
  background: '#ecfdf5',
  color: '#059669',
  fontWeight: 700,
  fontSize: 11,
  cursor: 'pointer'
};

const tripletStrictBadgeStyle: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 12,
  border: '1px solid #c7d2fe',
  background: '#eef2ff',
  color: '#4338ca',
  fontWeight: 700,
  fontSize: 11,
  cursor: 'pointer'
};

const pariteOffBadgeStyle: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  background: '#f8fafc',
  color: '#94a3b8',
  fontWeight: 600,
  fontSize: 11,
  cursor: 'pointer'
};

const stepperBtnStyle: React.CSSProperties = {
  width: 20,
  height: 20,
  border: '1px solid #cbd5e1',
  background: 'white',
  borderRadius: 4,
  fontSize: 12,
  fontWeight: 'bold',
  cursor: 'pointer',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center'
};

const goldTagStyle: React.CSSProperties = {
  background: '#fffbeb',
  border: '1px solid #fde68a',
  color: '#b45309',
  padding: '2px 5px',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 700
};

const silverTagStyle: React.CSSProperties = {
  background: '#f8fafc',
  border: '1px solid #cbd5e1',
  color: '#475569',
  padding: '2px 5px',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 700
};

const exclStrictBadgeStyle: React.CSSProperties = {
  background: '#fee2e2',
  border: '1px solid #fca5a5',
  color: '#dc2626',
  padding: '2px 5px',
  borderRadius: 4,
  fontSize: 10,
  fontWeight: 700
};

const exclSoftBadgeStyle: React.CSSProperties = {
  background: '#fef3c7',
  border: '1px solid #fde68a',
  color: '#d97706',
  padding: '2px 5px',
  borderRadius: 4,
  fontSize: 10,
  fontWeight: 700
};

const configBtnStyle: React.CSSProperties = {
  padding: '4px 8px',
  borderRadius: 4,
  border: '1px solid #bfdbfe',
  background: '#eff6ff',
  color: '#2563eb',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer'
};

const deleteIconBtnStyle: React.CSSProperties = {
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  fontSize: 12,
  padding: '2px 4px',
  opacity: 0.7
};

const miniIconBtnStyle: React.CSSProperties = {
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  fontSize: 11,
  padding: 0,
  opacity: 0.6
};

// DETAIL VIEW STYLES
const detailSidebarStyle: React.CSSProperties = {
  width: 250,
  borderRight: '1px solid #e2e8f0',
  background: '#f8fafc',
  display: 'flex',
  flexDirection: 'column'
};

const backToTableBtnStyle: React.CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  background: '#f1f5f9',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  fontSize: 11,
  fontWeight: 700,
  color: '#475569',
  cursor: 'pointer'
};

const agentItemStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: 6,
  marginBottom: 4,
  cursor: 'pointer',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  fontSize: 12,
  color: '#475569',
  transition: 'background 0.1s'
};

const selectedAgentItemStyle: React.CSSProperties = {
  ...agentItemStyle,
  background: 'white',
  color: '#2563eb',
  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  border: '1px solid #cbd5e1'
};

const miniBureauBadgeStyle: React.CSSProperties = {
  fontSize: 9,
  padding: '1px 4px',
  borderRadius: 3,
  background: '#eff6ff',
  color: '#1d4ed8',
  fontWeight: 700
};

const miniRateBadgeStyle: React.CSSProperties = {
  fontSize: 9,
  padding: '1px 4px',
  borderRadius: 3,
  background: '#fee2e2',
  color: '#dc2626',
  fontWeight: 700
};

const detailContentStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '20px 30px'
};

const detailHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 20,
  paddingBottom: 15,
  borderBottom: '1px solid #e2e8f0'
};

const avatarStyle: React.CSSProperties = {
  width: 44,
  height: 44,
  borderRadius: 8,
  background: '#2563eb',
  color: 'white',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  fontWeight: 800,
  fontSize: 15
};

const navArrowBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  background: 'white',
  color: '#475569',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const cardStyle: React.CSSProperties = {
  background: 'white',
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  padding: 20,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
};

const cardHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 15,
  paddingBottom: 10,
  borderBottom: '1px solid #f1f5f9'
};

const cardTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 15,
  color: '#1e293b'
};

const formRowStyle: React.CSSProperties = {
  marginBottom: 16
};

const formLabelStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: '#334155',
  display: 'block'
};

const formHintStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 400,
  color: '#64748b',
  display: 'block',
  marginTop: 2
};

const roleBtnStyle: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  background: '#f8fafc',
  color: '#64748b',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const selectedRoleBtnStyle: React.CSSProperties = {
  ...roleBtnStyle,
  background: '#2563eb',
  color: 'white',
  borderColor: '#2563eb'
};

const presetBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  background: '#f8fafc',
  fontSize: 11,
  fontWeight: 600,
  color: '#475569',
  cursor: 'pointer'
};

const activePresetBtnStyle: React.CSSProperties = {
  ...presetBtnStyle,
  background: '#2563eb',
  color: 'white',
  borderColor: '#2563eb'
};

const customRateInputStyle: React.CSSProperties = {
  width: 50,
  padding: '4px 6px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  fontSize: 11,
  fontWeight: 700,
  textAlign: 'center'
};

const stepperLargeBtnStyle: React.CSSProperties = {
  padding: '4px 10px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  background: '#f8fafc',
  fontSize: 12,
  fontWeight: 800,
  cursor: 'pointer'
};

const resetBalanceBtnStyle: React.CSSProperties = {
  padding: '3px 6px',
  borderRadius: 4,
  border: '1px solid #e2e8f0',
  background: 'none',
  fontSize: 10,
  color: '#64748b',
  cursor: 'pointer'
};

const exclRowStyle = (isStrict: boolean): React.CSSProperties => ({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '8px 12px',
  borderRadius: 6,
  border: `1px solid ${isStrict ? '#fecaca' : '#fde68a'}`,
  background: isStrict ? '#fef2f2' : '#fffbeb'
});

const exclStrictTagStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 800,
  background: '#ef4444',
  color: 'white',
  padding: '2px 6px',
  borderRadius: 4
};

const exclSoftTagStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 800,
  background: '#f59e0b',
  color: 'white',
  padding: '2px 6px',
  borderRadius: 4
};

const addExclFormBoxStyle: React.CSSProperties = {
  background: '#f8fafc',
  padding: 12,
  borderRadius: 8,
  border: '1px solid #e2e8f0'
};

const dayBadgeStyle: React.CSSProperties = {
  padding: '3px 5px',
  fontSize: 9,
  fontWeight: 700,
  borderRadius: 3,
  border: 'none',
  background: '#e2e8f0',
  color: '#64748b',
  cursor: 'pointer'
};

const dayBadgeSelectedStyle: React.CSSProperties = {
  ...dayBadgeStyle,
  background: '#2563eb',
  color: 'white'
};

const addMiniBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  background: '#2563eb',
  color: 'white',
  border: 'none',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer'
};

const cycleSectionStyle = (bg: string, bord: string): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${bord}`,
  borderRadius: 8,
  padding: 14
});

const goldPillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  background: '#fff7ed',
  border: '1px solid #fed7aa',
  color: '#b45309',
  padding: '3px 8px',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 700
};

const silverPillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  background: '#f8fafc',
  border: '1px solid #e2e8f0',
  color: '#475569',
  padding: '3px 8px',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 700
};

const pillDeleteBtnStyle: React.CSSProperties = {
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  color: '#94a3b8',
  fontWeight: 'bold',
  fontSize: 14,
  padding: 0
};

const addGoldBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 4,
  border: '1px solid #fcd34d',
  background: '#fef3c7',
  color: '#b45309',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer'
};

const addSilverBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  background: '#f1f5f9',
  color: '#475569',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer'
};

// COMMON FORM CONTROLS
const selectStyle: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  background: 'white'
};

const selectCompactStyle: React.CSSProperties = {
  padding: '4px 6px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  fontSize: 11
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  boxSizing: 'border-box'
};

const timeInputStyle: React.CSSProperties = {
  padding: '6px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  fontSize: 12,
  fontFamily: 'monospace'
};

const numberSmallInputStyle: React.CSSProperties = {
  width: 45,
  padding: '3px 5px',
  borderRadius: 4,
  border: '1px solid #cbd5e1',
  fontSize: 11,
  fontWeight: 'bold',
  textAlign: 'center'
};

const primaryActionBtnStyle: React.CSSProperties = {
  padding: '8px 14px',
  background: '#2563eb',
  color: 'white',
  border: 'none',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer'
};

const secondaryActionBtnStyle: React.CSSProperties = {
  padding: '8px 14px',
  background: '#f1f5f9',
  color: '#334155',
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer'
};

const smallActionBtnStyle: React.CSSProperties = {
  padding: '3px 8px',
  background: '#f1f5f9',
  color: '#475569',
  border: '1px solid #cbd5e1',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};

const smallDeleteBtnStyle: React.CSSProperties = {
  padding: '3px 8px',
  background: '#fee2e2',
  color: '#ef4444',
  border: '1px solid #fecaca',
  borderRadius: 4,
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer'
};
