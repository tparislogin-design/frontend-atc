import { useState, useEffect, useRef } from 'react';
import React from 'react';

// Composants
import PlanningTable from './PlanningTable';
import Bilan from './Bilan';
import { ConfigManager } from './ConfigManager';

// Utils
import { parseGoogleSheet } from './utils/sheetParser';
import { convertPreAssignmentsToRows } from './utils/dataConverters';
import { decimalToTime, timeToDecimal } from './utils/timeConverters';

// Services / Plug-in Solver
import { optimizePlanning, DEFAULT_SOLVER_URL, SOLVER_URL_PRESETS } from './services/solver';

// Import de TYPE
import type { AppConfig } from './utils/types';
import type { PlanningRow } from './services/solver';

// ==========================================
// 1. STYLES & CONSTANTES
// ==========================================

const sidebarSectionStyle: React.CSSProperties = { padding: 20, borderBottom: '1px solid #f1f5f9' };
const sidebarTitleStyle: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: '#64748b', letterSpacing: 0.5, marginBottom: 12, marginTop: 0, textTransform: 'uppercase' };
const labelStyle: React.CSSProperties = { fontSize: 12, color: '#475569', fontWeight: 500 };
const inputStyle: React.CSSProperties = { width: '100%', padding: '8px', fontSize: 12, border: '1px solid #cbd5e1', borderRadius: 4, marginTop: 4, boxSizing: 'border-box' };
const secondaryButtonStyle: React.CSSProperties = { width: '100%', background: '#22c55e', color: 'white', border: 'none', padding: '8px', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer', marginTop: 10 };
const rowStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 };
const numberInputStyle: React.CSSProperties = { width: 50, padding: '4px 8px', textAlign: 'right', fontSize: 12, border: '1px solid #cbd5e1', borderRadius: 4, fontWeight: 600, color: '#334155' };

const DEFAULT_CONFIG: AppConfig = {
  ANNEE: 2026,
  SHEET_URL: "https://docs.google.com/spreadsheets/d/1lLtFisk983kJ-Yu0rtPyJAoweHxnsKwzen_J1rxsJes/edit", 
  CONTROLEURS: ["GAO", "WBR", "PLC", "CML", "BBD", "LAK", "MZN", "TRT", "CLO", "LNN", "KGR", "FRD", "DAZ", "GNC", "DTY", "JCT"],
  CONTROLLERS_AFFECTES_BUREAU: [],
  CONTROLLERS_PARITE_STRICTE: [],
  CONTROLLERS_TRIPLET: [],
  CONTROLLERS_TRIPLET_STRICTE: [],
  AGENT_WORK_RATES: {},
  AGENT_BALANCES: {},
  EXCLUSIONS: [], 
  VACATIONS: { 
    "M":  { debut: 5.5, fin: 12.75 },
    "J1": { debut: 7.5, fin: 15.5 },
    "J2": { debut: 8.0, fin: 16.0 },
    "S":  { debut: 16.75, fin: 23.5 },
    "A1": { debut: 13.0, fin: 22.0 },
    "A2": { debut: 15.0, fin: 23.0 }
  },
  CYCLES: {}, 
  CONTRAT: { 
    MIN_REST_HOURS: 11,
    MAX_CONSECUTIVE_SHIFTS: 4, 
    MAX_HOURS_WEEK_CALENDAR: 32,
    MAX_HOURS_7_ROLLING: 44,
    MAX_BACKTRACKS: 10,
    SOLVER_TIME_LIMIT: 25,
    MAX_SHIFT_TOLERANCE: 1,
    BUFFER_DAYS: 4,
    REQUIRE_2_CONSECUTIVE_REST_DAYS: true,
    REST_DAYS_MODE: 'rolling_7',
    LOCKED_UNTIL_DAY: 0,
    WEIGHT_EQUITY: 1000,
    WEIGHT_OPTIONAL: 500
  }
};

// --- Versions de planning conservées (V0 → V9) ---
const MAX_SAVED_VERSIONS = 10;
const SAVED_PLANNINGS_KEY = 'tds_saved_plannings';

interface SavedPlanning {
  version: number;      // 0..9 → affiché "V0".."V9"
  data: PlanningRow[];        // lignes du planning (format solver : { Agent, "1": "M", ... })
  year: number;
  startDay: number;
  endDay: number;
  createdAt: string;    // ISO
}

type TabId = 'planning' | 'desiderata' | 'bilan' | 'config' | `v${number}`;

const versionLabel = (v: number) => `V${v}`;

const toolbarButtonStyle = (bg: string, color: string, border: string): React.CSSProperties => ({
  background: bg, color, border: `1px solid ${border}`, padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5
});

const TimeInput = ({ val, onSave }: { val: number, onSave: (v: number) => void }) => {
    const [displayVal, setDisplayVal] = useState(decimalToTime(val));
    useEffect(() => { setDisplayVal(decimalToTime(val)); }, [val]);
    const handleBlur = () => { onSave(timeToDecimal(displayVal)); setDisplayVal(decimalToTime(timeToDecimal(displayVal))); };
    return ( <input type="text" value={displayVal} onChange={(e) => setDisplayVal(e.target.value)} onBlur={handleBlur} onKeyDown={(e) => { if(e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} style={{ width: 50, fontSize: 12, textAlign: 'center', border: '1px solid #cbd5e1', borderRadius: 4, padding: '4px', fontWeight: '600', color: '#1e293b', fontFamily:'monospace' }} /> );
};

// ==========================================
// 2. COMPOSANT PRINCIPAL APP
// ==========================================

function App() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  
  const [year, setYear] = useState(2026);
  const [startDay, setStartDay] = useState(1); 
  const [endDay, setEndDay] = useState(28);
  
  const [preAssignments, setPreAssignments] = useState<any>({});
  const [planning, setPlanning] = useState<any[]>([]);
  
  const [softConstraints, setSoftConstraints] = useState<Set<string>>(new Set());
  const [orangeConstraints, setOrangeConstraints] = useState<Set<string>>(new Set());
  const [optionalCoverage, setOptionalCoverage] = useState<Record<string, string[]>>({});

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<{type: string, msg: string}>({type:'', msg:''});
  const [activeTab, setActiveTab] = useState<TabId>('planning');
  const [savedPlannings, setSavedPlannings] = useState<SavedPlanning[]>([]);
  // Version sous laquelle le planning courant a été conservé (null = pas encore conservé)
  const [currentPlanningVersion, setCurrentPlanningVersion] = useState<number | null>(null);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [showDesiderataMatch, setShowDesiderataMatch] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);

  const gridRef = useRef<any>(null);

  useEffect(() => {
    const saved = localStorage.getItem('tds_config');
    if (saved) {
        const parsed = JSON.parse(saved);
        setConfig(parsed);
        if (parsed.ANNEE) setYear(parsed.ANNEE);
    }
    try {
        const savedVersions = localStorage.getItem(SAVED_PLANNINGS_KEY);
        if (savedVersions) {
            const parsedVersions = JSON.parse(savedVersions);
            if (Array.isArray(parsedVersions)) setSavedPlannings(parsedVersions);
        }
    } catch (err) {
        console.error("Lecture des versions de planning impossible", err);
    }
  }, []);

  const persistSavedPlannings = (list: SavedPlanning[]) => {
      setSavedPlannings(list);
      try {
          localStorage.setItem(SAVED_PLANNINGS_KEY, JSON.stringify(list));
      } catch (err) {
          console.error("Sauvegarde des versions de planning impossible", err);
          setStatus({ type: 'error', msg: "Versions conservées pour cette session uniquement (stockage navigateur indisponible)." });
      }
  };

  const activeVersion: SavedPlanning | undefined = activeTab.startsWith('v')
      ? savedPlannings.find(p => p.version === Number(activeTab.slice(1)))
      : undefined;

  const handleSavePlanning = () => {
      if (planning.length === 0) return;
      const used = new Set(savedPlannings.map(p => p.version));
      let version = -1;
      for (let i = 0; i < MAX_SAVED_VERSIONS; i++) { if (!used.has(i)) { version = i; break; } }
      if (version === -1) {
          setStatus({ type: 'error', msg: `Limite atteinte (V0 à V${MAX_SAVED_VERSIONS - 1}). Supprimez une version pour en conserver une nouvelle.` });
          return;
      }
      const entry: SavedPlanning = {
          version,
          data: JSON.parse(JSON.stringify(planning)),
          year, startDay, endDay,
          createdAt: new Date().toISOString()
      };
      persistSavedPlannings([...savedPlannings, entry].sort((a, b) => a.version - b.version));
      setCurrentPlanningVersion(version);
      setStatus({ type: 'success', msg: `Planning conservé dans l'onglet ${versionLabel(version)}.` });
  };

  const handleDeleteVersion = (version: number) => {
      if (!window.confirm(`Supprimer définitivement le planning ${versionLabel(version)} ?`)) return;
      persistSavedPlannings(savedPlannings.filter(p => p.version !== version));
      if (currentPlanningVersion === version) setCurrentPlanningVersion(null);
      if (activeTab === `v${version}`) setActiveTab('planning');
      setStatus({ type: 'success', msg: `Planning ${versionLabel(version)} supprimé.` });
  };

  // Remplace le contenu de l'onglet Désidérata par les affectations d'un planning
  const handleInjectIntoDesiderata = (rows: any[], label: string) => {
      if (!rows || rows.length === 0) return;
      if (!window.confirm(`Remplacer tout le contenu de l'onglet Désidérata par le planning ${label} ?\n\nLes jours OFF ne seront pas repris (cases laissées vides).\nLes marquages Soft (violet) et Orange seront réinitialisés.`)) return;

      const next: Record<string, Record<string, string>> = {};
      rows.forEach(row => {
          const agent = row?.Agent;
          if (!agent) return;
          const days: Record<string, string> = {};
          Object.entries(row).forEach(([key, value]) => {
              if (key === 'Agent' || !/^\d+$/.test(key)) return;
              const code = value === null || value === undefined ? '' : String(value).trim().toUpperCase();
              // Les jours OFF ne sont pas injectés : la case reste libre pour le solveur
              if (code && !['OFF', 'O', '0'].includes(code)) days[key] = code;
          });
          next[agent] = days;
      });
      // Conserver les agents de la config absents du planning (lignes vides)
      (config.CONTROLEURS || []).forEach(agent => { if (!next[agent]) next[agent] = {}; });

      setPreAssignments(next);
      setSoftConstraints(new Set());
      setOrangeConstraints(new Set());
      setStatus({ type: 'success', msg: `Planning ${label} injecté dans les désidérata.` });
      setActiveTab('desiderata');
  };

  const updateConfig = (newConfig: AppConfig) => { setConfig(newConfig); localStorage.setItem('tds_config', JSON.stringify(newConfig)); };
  const handleYearChange = (val: string) => { setYear(parseInt(val) || 2026); updateConfig({ ...config, ANNEE: parseInt(val) || 2026 }); };
  const handleContratChange = (field: keyof typeof config.CONTRAT, val: string) => { updateConfig({ ...config, CONTRAT: { ...config.CONTRAT, [field]: parseInt(val) || 0 } }); };
  const handleUrlChange = (url: string) => { updateConfig({ ...config, SHEET_URL: url }); };
  const handleSolverUrlChange = (url: string) => { updateConfig({ ...config, SOLVER_URL: url }); };

  const handleAddVacation = () => {
      const code = window.prompt("Code ?")?.toUpperCase().trim();
      if (!code || config.VACATIONS[code]) return;
      updateConfig({ ...config, VACATIONS: { ...config.VACATIONS, [code]: { debut: 8.0, fin: 17.0 } } });
  };
  const handleDeleteVacation = (code: string) => {
      if (!window.confirm("Supprimer ?")) return;
      const v = { ...config.VACATIONS }; delete v[code];
      updateConfig({ ...config, VACATIONS: v });
  };
  const handleChangeVacation = (code: string, f: string, v: number) => {
      // @ts-ignore
      updateConfig({ ...config, VACATIONS: { ...config.VACATIONS, [code]: { ...config.VACATIONS[code], [f]: v } } });
  };

  const handleAddBureau = () => {
      const agent = window.prompt("Agent Bureau ?")?.toUpperCase().trim();
      if (!agent) return;
      const list = config.CONTROLLERS_AFFECTES_BUREAU || [];
      if (!list.includes(agent)) updateConfig({ ...config, CONTROLLERS_AFFECTES_BUREAU: [...list, agent] });
  };
  const handleRemoveBureau = (agent: string) => {
      updateConfig({ ...config, CONTROLLERS_AFFECTES_BUREAU: (config.CONTROLLERS_AFFECTES_BUREAU || []).filter(a => a !== agent) });
  };

  const handleUpdateBalance = (agent: string, value: number) => {
      const currentBalances = config.AGENT_BALANCES || {};
      if (value === 0) {
          const newBalances = { ...currentBalances };
          delete newBalances[agent];
          updateConfig({ ...config, AGENT_BALANCES: newBalances });
      } else {
          updateConfig({ ...config, AGENT_BALANCES: { ...currentBalances, [agent]: value } });
      }
  };

  const handleExportConfig = () => {
      const data = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(config, null, 2));
      const a = document.createElement('a'); a.href = data; a.download = `tds_config_${year}.json`; a.click();
  };
  
  const handleImportConfig = (event: React.ChangeEvent<HTMLInputElement>) => {
      const fileReader = new FileReader();
      if (event.target.files && event.target.files[0]) {
          fileReader.readAsText(event.target.files[0], "UTF-8");
          fileReader.onload = (e) => {
              try {
                  const c = JSON.parse(e.target?.result as string);
                  if (c.VACATIONS) { setConfig(c); if(c.ANNEE) setYear(c.ANNEE); alert("OK"); }
              } catch (err) { 
                  console.error("Erreur de parsing JSON", err); // CORRECTION ICI
                  alert("Erreur fichier"); 
              }
          };
      }
  };

  const handleToggleSoft = (agent: string, day: number) => {
      const key = `${agent}_${day}`;
      const s = new Set(softConstraints);
      const o = new Set(orangeConstraints);
      if (s.has(key)) {
          s.delete(key);
      } else {
          s.add(key);
          o.delete(key); // Mutuellement exclusif
      }
      setSoftConstraints(s);
      setOrangeConstraints(o);
  };

  const handleToggleOrange = (agent: string, day: number) => {
      const key = `${agent}_${day}`;
      const o = new Set(orangeConstraints);
      const s = new Set(softConstraints);
      if (o.has(key)) {
          o.delete(key);
      } else {
          o.add(key);
          s.delete(key); // Mutuellement exclusif
      }
      setOrangeConstraints(o);
      setSoftConstraints(s);
  };
  const handleToggleRowSoft = (agent: string) => {
      const days = preAssignments[agent];
      if (!days) return;
      const rowKeys = new Set<string>();
      let count = 0;
      Object.keys(days).forEach(day => {
          if (days[day] && days[day] !== "") { rowKeys.add(`${agent}_${day}`); count++; }
      });
      if (count === 0) return;
      let allRowSoft = true;
      rowKeys.forEach(k => { if (!softConstraints.has(k)) allRowSoft = false; });
      const newSoft = new Set(softConstraints);
      if (allRowSoft) rowKeys.forEach(k => newSoft.delete(k)); 
      else rowKeys.forEach(k => newSoft.add(k));    
      setSoftConstraints(newSoft);
  };
  const handleToggleAllCSoft = () => {
      const allCKeys = new Set<string>();
      let count = 0;
      Object.entries(preAssignments).forEach(([agent, days]:[string, any]) => {
          Object.keys(days).forEach(day => {
              const req = days[day];
              if (req) {
                  const allowed = String(req).split(/[,/ ]+/).map(s => s.trim().toUpperCase()).filter(s => s !== '');
                  if (allowed.includes('C')) { allCKeys.add(`${agent}_${day}`); count++; }
              }
          });
      });
      if (count === 0) return alert("Aucun congé (C) trouvé.");
      let allCSoft = true;
      allCKeys.forEach(k => { if (!softConstraints.has(k)) allCSoft = false; });
      const newSoft = new Set(softConstraints);
      if (allCSoft) allCKeys.forEach(k => newSoft.delete(k)); 
      else allCKeys.forEach(k => newSoft.add(k));    
      setSoftConstraints(newSoft);
  };
  const handleToggleAllSoft = () => {
      const allKeys = new Set<string>();
      let count = 0;
      Object.entries(preAssignments).forEach(([a, days]: [string, any]) => {
          Object.keys(days).forEach(d => { if (days[d]) { allKeys.add(`${a}_${d}`); count++; } });
      });
      if (count === 0) return alert("Rien à cercler");
      setSoftConstraints(softConstraints.size === count ? new Set() : allKeys);
  };

  const handleClearDesiderata = () => {
      if (!window.confirm("Êtes-vous sûr de vouloir effacer le contenu de toutes les cases de désidérata (en conservant les agents) ?")) return;
      const cleared: any = {};
      if (config.CONTROLEURS) {
          config.CONTROLEURS.forEach(agent => {
              cleared[agent] = {};
          });
      }
      setPreAssignments(cleared);
      setSoftConstraints(new Set());
      setOrangeConstraints(new Set());
      setStatus({ type: 'success', msg: 'Contenu des désidérata effacé.' });
  };

  const handleCellValueChanged = (event: any) => {
      const agentName = event.data.Agent;
      const dayStr = event.column.getColId();
      const newValue = event.newValue;

      if (!agentName || !dayStr) return;

      const updatedPreAssignments = { ...preAssignments };
      if (!updatedPreAssignments[agentName]) {
          updatedPreAssignments[agentName] = {};
      }

      if (newValue === null || newValue === undefined || String(newValue).trim() === '') {
          delete updatedPreAssignments[agentName][dayStr];
          if (Object.keys(updatedPreAssignments[agentName]).length === 0) {
              delete updatedPreAssignments[agentName];
          }
          // Nettoyer les contraintes soft/orange si la cellule est vidée
          const key = `${agentName}_${dayStr}`;
          const s = new Set(softConstraints);
          const o = new Set(orangeConstraints);
          s.delete(key);
          o.delete(key);
          setSoftConstraints(s);
          setOrangeConstraints(o);
      } else {
          updatedPreAssignments[agentName][dayStr] = String(newValue).trim().toUpperCase();
      }

      setPreAssignments(updatedPreAssignments);
  };

  const handleToggleOptionalCoverage = (dayNum: number, shiftCode: string) => {
      const dayStr = dayNum.toString();
      const current = optionalCoverage[dayStr] || [];
      const next = current.includes(shiftCode) ? current.filter(s => s !== shiftCode) : [...current, shiftCode];
      setOptionalCoverage({ ...optionalCoverage, [dayStr]: next });
  };
  const handleToggleGlobalOptional = (shiftCode: string) => {
      const daysList = [];
      if (startDay <= endDay) { for (let i = startDay; i <= endDay; i++) daysList.push(i.toString()); }
      else { for (let i = startDay; i <= 365; i++) daysList.push(i.toString()); for (let i = 1; i <= endDay; i++) daysList.push(i.toString()); }
      const isAll = daysList.every(d => optionalCoverage[d] && optionalCoverage[d].includes(shiftCode));
      const newCov = { ...optionalCoverage };
      daysList.forEach(d => {
          const cur = newCov[d] || [];
          if (isAll) newCov[d] = cur.filter(s => s !== shiftCode);
          else if (!cur.includes(shiftCode)) newCov[d] = [...cur, shiftCode];
      });
      setOptionalCoverage(newCov);
  };

  const handleImport = async () => {
    setStatus({type:'loading', msg:'📡 Lecture...'});
    try {
        const urlToUse = config.SHEET_URL || "https://docs.google.com/spreadsheets/d/1lLtFisk983kJ-Yu0rtPyJAoweHxnsKwzen_J1rxsJes/edit";
        const data = await parseGoogleSheet(urlToUse, startDay, endDay); 
        
        const importedAgents = Object.keys(data);
        updateConfig({ ...config, CONTROLEURS: importedAgents });

        setPreAssignments(data); setSoftConstraints(new Set()); setOrangeConstraints(new Set()); 
        setStatus({type:'success', msg: `OK (${importedAgents.length} agents)`});
        setActiveTab('desiderata');
    } catch (e: any) { setStatus({type:'error', msg: `Erreur: ${e.toString()}`}); }
  };

  const handleOptimize = async () => {
      setLoading(true); 
      setProgress(5); 
      setStatus({type:'loading', msg: 'Envoi au solveur...'});
      
      const lockedUntil = config.CONTRAT?.LOCKED_UNTIL_DAY || 0;
      const lockedDays = [];
      for(let i = startDay; i <= lockedUntil; i++) lockedDays.push(i);

      let secondsElapsed = 0;
      const interval = setInterval(() => {
          secondsElapsed += 1;
          setProgress((prev) => (prev >= 90 ? 90 : prev + 5));
          setStatus({
              type: 'loading', 
              msg: `Envoi au solveur... Résolution en cours (${secondsElapsed}s écoulée${secondsElapsed > 1 ? 's' : ''})`
          });
      }, 1000);

      try {
          const res = await optimizePlanning({
              year,
              startDay,
              endDay,
              config,
              preAssignments,
              softConstraints: Array.from(softConstraints),
              orangeConstraints: Array.from(orangeConstraints),
              optionalCoverage,
              lockedDays
          });
          
          clearInterval(interval);
          setProgress(100);

          if (res.success && res.data) { 
              // Suppression des OFF : les jours non travaillés deviennent des cases vides
              const generatedPlanning = res.data.map(row => {
                  const cleaned: typeof row = {};
                  Object.entries(row).forEach(([key, value]) => {
                      const code = value === null || value === undefined ? '' : String(value).trim().toUpperCase();
                      cleaned[key] = key !== 'Agent' && ['OFF', 'O', '0'].includes(code) ? '' : value;
                  });
                  return cleaned;
              });
              const desiredOrder = Object.keys(preAssignments);
              if (desiredOrder.length > 0) {
                  generatedPlanning.sort((a: any, b: any) => {
                      const idxA = desiredOrder.indexOf(a.Agent);
                      const idxB = desiredOrder.indexOf(b.Agent);
                      return (idxA=== -1 ? 9999 : idxA) - (idxB === -1 ? 9999 : idxB);
                  });
              }
              setPlanning(generatedPlanning);
              setCurrentPlanningVersion(null);
              setStatus({type:'success', msg:`Généré avec succès en ${secondsElapsed}s !`}); 
              setActiveTab('planning'); 
          }
          else setStatus({type:'error', msg: res.message || 'Infeasible'});
      } catch(e: any) { 
          clearInterval(interval);
          setStatus({type:'error', msg: e.message || 'Erreur API'}); 
      }
      finally { 
          setLoading(false); 
          setTimeout(() => setProgress(0), 1000);
      }
  };

  const handleCopyToExcel = () => {
      if (gridRef.current && gridRef.current.api) {
          const data = gridRef.current.api.getDataAsCsv({ suppressQuotes: true, columnSeparator: '\t' });
          navigator.clipboard.writeText(data).then(() => {
              alert("✅ Planning copié ! Faites Ctrl+V dans Excel ou Google Sheets.");
          }).catch(err => { 
              console.error(err); // CORRECTION ICI AUSSI POUR ESLINT
              alert("Erreur lors de la copie."); 
          });
      }
  };

  const gridData = activeTab === 'desiderata'
      ? convertPreAssignmentsToRows(preAssignments)
      : activeVersion ? activeVersion.data : planning;
  const isPlanningLikeTab = activeTab === 'planning' || !!activeVersion;

  const tabButtonStyle = (selected: boolean, isVersion = false): React.CSSProperties => ({
      padding: isVersion ? '6px 10px' : '6px 12px', borderRadius: 6,
      border: isVersion ? `1px solid ${selected ? '#86efac' : '#e2e8f0'}` : 'none',
      background: selected ? (isVersion ? '#f0fdf4' : '#eff6ff') : 'transparent',
      color: selected ? (isVersion ? '#15803d' : '#2563eb') : '#64748b',
      cursor: 'pointer', fontWeight: 'bold', fontSize: isVersion ? 12 : undefined
  });

  return (
    <div style={{display: 'flex', flexDirection: 'column', height: '100vh', background: '#f8fafc', fontFamily: 'sans-serif'}}>
        <header style={{height: 60, background: 'white', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', padding: '0 20px', justifyContent: 'space-between', flexShrink: 0}}>
            <div style={{display:'flex', gap:10, alignItems:'center'}}><span style={{fontSize:20}}>✈️</span> <span style={{fontWeight:'bold'}}>TDS Guru</span></div>
            <div style={{display:'flex', gap:5}}>
                <button onClick={() => setActiveTab('planning')} style={tabButtonStyle(activeTab === 'planning')}>Planning</button>
                {savedPlannings.map(p => (
                    <button key={p.version} onClick={() => setActiveTab(`v${p.version}`)} style={tabButtonStyle(activeTab === `v${p.version}`, true)} title={`Conservé le ${new Date(p.createdAt).toLocaleString()} — jours ${p.startDay} → ${p.endDay} (${p.year})`}>{versionLabel(p.version)}</button>
                ))}
                {(['Desiderata', 'Bilan', 'Config'] as const).map(t => (
                    <button key={t} onClick={() => setActiveTab(t.toLowerCase() as TabId)} style={tabButtonStyle(activeTab === t.toLowerCase())}>{t}</button>
                ))}
            </div>
            <div style={{display:'flex', gap:10, alignItems:'center'}}>
                {isPlanningLikeTab && (
                    <div style={{display:'flex', gap: 5}}>
                        {activeTab === 'planning' && planning.length > 0 && (
                            currentPlanningVersion !== null ? (
                                <button disabled style={{...toolbarButtonStyle('#f8fafc', '#64748b', '#e2e8f0'), cursor: 'default'}} title="Ce planning est déjà conservé">✅ Conservé ({versionLabel(currentPlanningVersion)})</button>
                            ) : (
                                <button onClick={handleSavePlanning} disabled={loading} style={toolbarButtonStyle('#eef2ff', '#4f46e5', '#c7d2fe')} title={`Conserver ce planning dans un onglet V0 à V${MAX_SAVED_VERSIONS - 1}`}>💾 Conserver</button>
                            )
                        )}
                        {((activeTab === 'planning' && planning.length > 0) || activeVersion) && (
                            <button
                                onClick={() => activeVersion
                                    ? handleInjectIntoDesiderata(activeVersion.data, versionLabel(activeVersion.version))
                                    : handleInjectIntoDesiderata(planning, currentPlanningVersion !== null ? versionLabel(currentPlanningVersion) : 'courant')}
                                style={toolbarButtonStyle('#fff7ed', '#c2410c', '#fed7aa')}
                                title="Remplacer le contenu de l'onglet Désidérata par ce planning"
                            >↩️ Injecter dans Désidérata</button>
                        )}
                        {activeVersion && (
                            <button onClick={() => handleDeleteVersion(activeVersion.version)} style={toolbarButtonStyle('#fee2e2', '#dc2626', '#fca5a5')} title="Supprimer cette version">🗑️ Supprimer</button>
                        )}
                        <button onClick={handleCopyToExcel} style={toolbarButtonStyle('#f0fdf4', '#16a34a', '#bbf7d0')}>📋 Copier</button>
                        <button onClick={() => setShowDesiderataMatch(!showDesiderataMatch)} style={{background: showDesiderataMatch ? '#e0f2fe' : 'transparent', color: showDesiderataMatch ? '#0284c7' : '#64748b', border: showDesiderataMatch ? '1px solid #7dd3fc' : '1px solid #e2e8f0', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600}}>{showDesiderataMatch ? '👁️ Masquer Demandes' : '👁️ Voir Demandes'}</button>
                    </div>
                )}
                {activeTab === 'desiderata' && (
                    <div style={{display:'flex', gap: 5}}>
                        <button onClick={handleToggleAllCSoft} style={{background:'#fef3c7', color:'#b45309', border:'1px solid #fde68a', padding:'6px 12px', borderRadius:6, cursor:'pointer', fontSize: 12, fontWeight: 600}} title="Rendre tous les congés optionnels">🏖️ C Soft</button>
                        <button onClick={handleToggleAllSoft} style={{background:'#f3e8ff', color:'#9333ea', border:'1px solid #d8b4fe', padding:'6px 12px', borderRadius:6, cursor:'pointer', fontSize: 12, fontWeight: 600}} title="Priorité basse (Violet)">{softConstraints.size > 0 ? '🟣 Tout Reset' : '🟣 Tout Soft'}</button>
                        <button onClick={handleClearDesiderata} style={{background:'#fee2e2', color:'#dc2626', border:'1px solid #fca5a5', padding:'6px 12px', borderRadius:6, cursor:'pointer', fontSize: 12, fontWeight: 600}} title="Effacer tous les désidérata">🗑️ Tout Effacer</button>
                    </div>
                )}
                <input type="range" min="50" max="150" value={zoomLevel} onChange={e => setZoomLevel(Number(e.target.value))} style={{width:80}} />
                <button onClick={handleOptimize} disabled={loading} style={{background:'#2563eb', color:'white', border:'none', padding:'8px 16px', borderRadius:6, cursor:'pointer'}}>{loading ? '...' : '⚡ Générer'}</button>
                <button onClick={() => setShowSidebar(!showSidebar)} style={{background:'white', border:'1px solid #cbd5e1', padding:'8px', borderRadius:6, cursor:'pointer'}}>⚙️</button>
            </div>
        </header>

        <div style={{flex:1, display:'flex', overflow:'hidden'}}>
            <div style={{flex:1, display:'flex', flexDirection:'column'}}>
                {loading && (
                    <div style={{width:'100%', height: 4, background:'#e2e8f0', overflow:'hidden'}}>
                        <div style={{width:`${progress}%`, height:'100%', background:'#2563eb', transition:'width 0.3s ease'}} />
                    </div>
                )}
                {status.msg && <div style={{padding:10, background: status.type==='error'?'#fee2e2':'#dcfce7', color: status.type==='error'?'#b91c1c':'#15803d'}}>{status.msg}</div>}
                {activeVersion && (
                    <div style={{padding:'6px 12px', fontSize:12, background:'#f0fdf4', color:'#166534', borderBottom:'1px solid #dcfce7'}}>
                        <b>{versionLabel(activeVersion.version)}</b> — conservé le {new Date(activeVersion.createdAt).toLocaleString()} · jours {activeVersion.startDay} → {activeVersion.endDay} ({activeVersion.year})
                        {(activeVersion.startDay !== startDay || activeVersion.endDay !== endDay || activeVersion.year !== year) && (
                            <span style={{color:'#b45309', marginLeft:8}}>⚠️ Période différente des paramètres actuels ({startDay} → {endDay}, {year})</span>
                        )}
                    </div>
                )}
                <div style={{flex:1, background:'white', overflow:'hidden'}}>
                    {(isPlanningLikeTab || activeTab === 'desiderata') && (
                        <PlanningTable 
                            data={gridData} year={year} startDay={startDay} endDay={endDay} config={config}
                            isDesiderataView={activeTab === 'desiderata'} preAssignments={preAssignments}
                            showDesiderataMatch={isPlanningLikeTab ? showDesiderataMatch : false}
                            softConstraints={softConstraints} onToggleSoft={handleToggleSoft}
                            orangeConstraints={orangeConstraints} onToggleOrange={handleToggleOrange}
                            zoomLevel={zoomLevel}
                            optionalCoverage={optionalCoverage} onToggleOptionalCoverage={handleToggleOptionalCoverage}
                            onToggleGlobalOptional={handleToggleGlobalOptional}
                            onUpdateBalance={handleUpdateBalance}
                            onToggleRowSoft={handleToggleRowSoft}
                            onCellValueChanged={handleCellValueChanged}
                            gridRef={gridRef}
                        />
                    )}
                    {activeTab === 'bilan' && <Bilan planning={planning} config={config} year={year} startDay={startDay} endDay={endDay} />}
                    {activeTab === 'config' && (
                        <ConfigManager
                            config={config}
                            onUpdateConfig={updateConfig}
                            year={year}
                            onYearChange={handleYearChange}
                            startDay={startDay}
                            endDay={endDay}
                            onStartDayChange={setStartDay}
                            onEndDayChange={setEndDay}
                            onExportConfig={handleExportConfig}
                            onImportConfig={handleImportConfig}
                            onImportSheet={handleImport}
                            onUrlChange={handleUrlChange}
                        />
                    )}
                </div>
            </div>

            {showSidebar && activeTab !== 'config' && (
                <div style={{width:320, background:'white', borderLeft:'1px solid #e2e8f0', padding:20, overflowY:'auto'}}>
                    <div style={sidebarSectionStyle}>
                        <h3 style={{...sidebarTitleStyle, color:'#8b5cf6'}}>💾 SAUVEGARDE CONFIG</h3>
                        <div style={{display:'flex', gap:10}}>
                            <button onClick={handleExportConfig} style={{flex:1, padding:'8px', background:'#f3f4f6', border:'1px solid #d1d5db', borderRadius:4, cursor:'pointer', fontSize:11, fontWeight:600, color:'#374151'}}>⬇️ Sauvegarder</button>
                            <label style={{flex:1, padding:'8px', background:'#f3f4f6', border:'1px solid #d1d5db', borderRadius:4, cursor:'pointer', fontSize:11, fontWeight:600, color:'#374151', textAlign:'center'}}>⬆️ Charger<input type="file" accept=".json" onChange={handleImportConfig} style={{display:'none'}} /></label>
                        </div>
                    </div>
                    
                    <div style={sidebarSectionStyle}>
                        <h3 style={sidebarTitleStyle}>📗 SOURCE CSV (LECTURE)</h3>
                        <div style={{marginBottom:10}}><label style={labelStyle}>URL Google Sheet (Public)</label><input type="text" value={config.SHEET_URL || ""} onChange={e=>handleUrlChange(e.target.value)} style={inputStyle}/></div>
                        <button onClick={handleImport} style={secondaryButtonStyle}>📥 Importer Désidérata</button>
                    </div>

                    <div style={sidebarSectionStyle}>
                        <h3 style={{...sidebarTitleStyle, color:'#0284c7'}}>🔌 SOLVER BACKEND (PLUG-IN)</h3>
                        <div style={{marginBottom:10}}>
                            <label style={labelStyle}>URL API Optimisation</label>
                            {(() => {
                                const current = (config.SOLVER_URL || "").trim();
                                const isPreset = current === "" || SOLVER_URL_PRESETS.some(p => p.url === current);
                                const defaultLabel = SOLVER_URL_PRESETS.find(p => p.url === DEFAULT_SOLVER_URL)?.label || DEFAULT_SOLVER_URL;
                                return (
                                    <>
                                        <select
                                            value={isPreset ? current : "__custom__"}
                                            onChange={e => handleSolverUrlChange(e.target.value === "__custom__" ? "https://" : e.target.value)}
                                            style={inputStyle}
                                            title="Backend utilisé pour la résolution"
                                        >
                                            <option value="">Par défaut ({defaultLabel})</option>
                                            {SOLVER_URL_PRESETS.map(p => (
                                                <option key={p.url} value={p.url}>{p.label} — {p.url}</option>
                                            ))}
                                            <option value="__custom__">Autre URL…</option>
                                        </select>
                                        {!isPreset && (
                                            <input
                                                type="text"
                                                value={config.SOLVER_URL || ""}
                                                placeholder={DEFAULT_SOLVER_URL}
                                                onChange={e=>handleSolverUrlChange(e.target.value)}
                                                style={{...inputStyle, marginTop:6}}
                                                title="URL personnalisée de l'API de résolution"
                                            />
                                        )}
                                    </>
                                );
                            })()}
                        </div>
                    </div>

                    <div style={sidebarSectionStyle}>
                        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10}}>
                            <h3 style={{...sidebarTitleStyle, color:'#2563eb', marginBottom:0}}>🏢 AGENTS BUREAU</h3>
                            <button onClick={handleAddBureau} style={{fontSize:11, padding:'4px 8px', background:'#eff6ff', color:'#2563eb', border:'1px solid #bfdbfe', borderRadius:4, cursor:'pointer', fontWeight:'bold'}}>+ Ajouter</button>
                        </div>
                        <div style={{display:'flex', flexWrap:'wrap', gap:6}}>
                            {(config.CONTROLLERS_AFFECTES_BUREAU || []).map((agent: string) => (
                                <div key={agent} style={{display:'flex', alignItems:'center', gap:4, background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:4, padding:'2px 6px', fontSize:11, color:'#1e40af', fontWeight:600}}>{agent}<span onClick={() => handleRemoveBureau(agent)} style={{cursor:'pointer', color:'#ef4444', fontWeight:'bold', marginLeft:2}}>×</span></div>
                            ))}
                        </div>
                    </div>

                    <div style={sidebarSectionStyle}>
                        <h3 style={{...sidebarTitleStyle, color:'#3b82f6'}}>⚙️ PARAMÈTRES GÉNÉRAUX</h3>
                        <div style={rowStyle}><label style={labelStyle}>Année</label><input type="number" value={year} onChange={e=>handleYearChange(e.target.value)} style={numberInputStyle}/></div>
                        <div style={rowStyle}><label style={labelStyle}>Jour Début</label><input type="number" value={startDay} onChange={e=>setStartDay(Number(e.target.value))} style={numberInputStyle}/></div>
                        <div style={rowStyle}><label style={labelStyle}>Jour Fin</label><input type="number" value={endDay} onChange={e=>setEndDay(Number(e.target.value))} style={numberInputStyle}/></div>
                        <div style={{height:1, background:'#f1f5f9', margin:'10px 0'}}></div>
                        
                        <div style={rowStyle}><label style={labelStyle}>Jour Figé (Historique)</label><input type="number" value={config.CONTRAT.LOCKED_UNTIL_DAY || 0} onChange={e=>handleContratChange('LOCKED_UNTIL_DAY', e.target.value)} style={{...numberInputStyle, color:'#64748b'}} title="Tous les jours jusqu'à cette valeur incluse ne seront pas modifiés par le solveur." /></div>
                        <div style={rowStyle}><label style={labelStyle}>Tolérance Cible</label><input type="number" value={config.CONTRAT.MAX_SHIFT_TOLERANCE ?? 1} onChange={e=>handleContratChange('MAX_SHIFT_TOLERANCE', e.target.value)} style={{...numberInputStyle, color:'#d97706'}} /></div>
                        
                        <div style={rowStyle}><label style={labelStyle}>Temps Limite (sec)</label><input type="number" value={config.CONTRAT.SOLVER_TIME_LIMIT || 25} onChange={e=>handleContratChange('SOLVER_TIME_LIMIT', e.target.value)} style={{...numberInputStyle, color:'#3b82f6', fontWeight:'bold'}} /></div>
                        
                        <div style={rowStyle}><label style={labelStyle}>Poids: Équité</label><input type="number" value={config.CONTRAT.WEIGHT_EQUITY ?? 1000} onChange={e=>handleContratChange('WEIGHT_EQUITY', e.target.value)} style={{...numberInputStyle, color:'#8b5cf6'}} title="Importance du lissage de la charge de travail" /></div>
                        <div style={rowStyle}><label style={labelStyle}>Poids: Trous Opt</label><input type="number" value={config.CONTRAT.WEIGHT_OPTIONAL ?? 500} onChange={e=>handleContratChange('WEIGHT_OPTIONAL', e.target.value)} style={{...numberInputStyle, color:'#8b5cf6'}} title="Pénalité si un poste bleu n'est pas couvert" /></div>

                        <div style={{height:1, background:'#f1f5f9', margin:'10px 0'}}></div>

                        <div style={rowStyle}><label style={labelStyle}>Max Heures (7j glissants)</label><input type="number" value={config.CONTRAT.MAX_HOURS_7_ROLLING} onChange={e=>handleContratChange('MAX_HOURS_7_ROLLING', e.target.value)} style={numberInputStyle} /></div>
                        <div style={rowStyle}><label style={labelStyle}>Max Heures (Sem. Civile)</label><input type="number" value={config.CONTRAT.MAX_HOURS_WEEK_CALENDAR} onChange={e=>handleContratChange('MAX_HOURS_WEEK_CALENDAR', e.target.value)} style={numberInputStyle} /></div>
                        <div style={rowStyle}><label style={labelStyle}>Repos Min (h)</label><input type="number" value={config.CONTRAT.MIN_REST_HOURS} onChange={e=>handleContratChange('MIN_REST_HOURS', e.target.value)} style={numberInputStyle} /></div>
                        <div style={rowStyle}><label style={labelStyle}>Max Jours Consécutifs</label><input type="number" value={config.CONTRAT.MAX_CONSECUTIVE_SHIFTS} onChange={e=>handleContratChange('MAX_CONSECUTIVE_SHIFTS', e.target.value)} style={numberInputStyle} /></div>
                    </div>

                    <div style={sidebarSectionStyle}>
                        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10}}>
                            <h3 style={{...sidebarTitleStyle, color:'#10b981', marginBottom:0}}>🕒 VACATIONS (HH:MM)</h3>
                            <button onClick={handleAddVacation} style={{fontSize:11, padding:'4px 8px', background:'#ecfdf5', color:'#10b981', border:'1px solid #a7f3d0', borderRadius:4, cursor:'pointer', fontWeight:'bold'}}>+ Ajouter</button>
                        </div>
                        {Object.entries(config.VACATIONS).map(([code, horaire]: any) => (
                            <div key={code} style={{display:'flex', alignItems:'center', gap:5, marginBottom:5, background:'#f8fafc', padding:6, borderRadius:6, border:'1px solid #f1f5f9'}}>
                                <span style={{fontWeight:'bold', fontSize:12, minWidth:35, textAlign:'center', background:'white', border:'1px solid #e2e8f0', borderRadius:4, padding:'4px 0', color:'#334155'}}>{code}</span>
                                <TimeInput val={horaire.debut} onSave={(v) => handleChangeVacation(code, 'debut', v)} />
                                <span style={{color:'#94a3b8', fontSize:10}}>➜</span>
                                <TimeInput val={horaire.fin} onSave={(v) => handleChangeVacation(code, 'fin', v)} />
                                <span onClick={() => handleDeleteVacation(code)} style={{cursor:'pointer', marginLeft:'auto', fontSize:16, color:'#ef4444', fontWeight:'bold', padding:'0 4px'}} title="Supprimer">×</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    </div>
  );
}

export default App;
