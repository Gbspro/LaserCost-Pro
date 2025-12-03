import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DEFAULT_CONFIG, MATERIAL_TYPES, SHEET_THICKNESSES } from './constants';
import { GlobalConfig, DxfStats, CostBreakdown, HistoryItem } from './types';
import { parseDxfText, calculateStatsFromEntities } from './utils/dxfParser';
import { analyzeCostWithGemini } from './services/geminiService';
import { InputGroup } from './components/InputGroup';
import { DxfPreview } from './components/DxfPreview';

// --- Icons ---
const UploadIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
  </svg>
);
const SparklesIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
  </svg>
);
const PrinterIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
  </svg>
);
const SaveIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
  </svg>
);
const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
  </svg>
);
const ResetIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
);

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'calculator' | 'history'>('calculator');
  const [config, setConfig] = useState<GlobalConfig>(DEFAULT_CONFIG);
  const [dxfStats, setDxfStats] = useState<DxfStats | null>(null);
  const [currentFileName, setCurrentFileName] = useState<string>("");
  const [geminiAnalysis, setGeminiAnalysis] = useState<string>("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [fileError, setFileError] = useState<string>("");
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    const saved = localStorage.getItem('laserCostHistory');
    return saved ? JSON.parse(saved) : [];
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem('laserCostHistory', JSON.stringify(history));
  }, [history]);

  // Helpers
  const updateMachine = (key: keyof GlobalConfig['machine'], val: string) => 
    setConfig(p => ({ ...p, machine: { ...p.machine, [key]: parseFloat(val) || 0 } }));
  const updatePower = (key: keyof GlobalConfig['power'], val: string) => 
    setConfig(p => ({ ...p, power: { ...p.power, [key]: parseFloat(val) || 0 } }));
  const updateGas = (key: keyof GlobalConfig['gas'], val: string) => 
    setConfig(p => ({ ...p, gas: { ...p.gas, [key]: key === 'type' ? val : (parseFloat(val) || 0) } }));
  const updateLabor = (key: keyof GlobalConfig['labor'], val: string) => 
    setConfig(p => ({ ...p, labor: { ...p.labor, [key]: parseFloat(val) || 0 } }));
  const updateMaterial = (key: keyof GlobalConfig['material'], val: string | number) => 
    setConfig(p => ({ ...p, material: { ...p.material, [key]: key === 'type' ? val : (parseFloat(val as string) || 0) } }));
  const updateCutting = (key: keyof GlobalConfig['cutting'], val: string) => 
    setConfig(p => ({ ...p, cutting: { ...p.cutting, [key]: parseFloat(val) || 0 } }));

  const handleReset = () => {
      setDxfStats(null);
      setGeminiAnalysis("");
      setFileError("");
      setCurrentFileName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCurrentFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      try {
        const stats = parseDxfText(text);
        if (stats.entityCount === 0) {
            setFileError("NO ENTITIES FOUND");
            setDxfStats(null);
        } else {
            setDxfStats(stats);
            setFileError("");
            setGeminiAnalysis("");
        }
      } catch (err) {
        setFileError("INVALID DXF FORMAT");
        console.error(err);
      }
    };
    reader.readAsText(file);
  };

  const handleDeleteEntities = (indicesToRemove: number[]) => {
      if (!dxfStats) return;
      const indexSet = new Set(indicesToRemove);
      const newEntities = dxfStats.entities.filter((_, i) => !indexSet.has(i));
      
      if (newEntities.length === 0) {
          const emptyStats = calculateStatsFromEntities([]);
          setDxfStats(emptyStats);
      } else {
          const newStats = calculateStatsFromEntities(newEntities);
          setDxfStats(newStats);
      }
      setGeminiAnalysis(""); 
  };

  const breakdown = useMemo<CostBreakdown>(() => {
    const depreciationHourly = config.machine.capitalCost / (config.machine.lifeYears * config.machine.workingHoursPerYear);
    const electricityHourly = config.power.laserPowerKw * config.power.electricityRate;
    const gasHourly = config.gas.costPerUnit * config.gas.consumptionRate;
    const consumablesHourly = config.cutting.consumablesCostPerHour;
    const laborHourly = config.labor.ratePerHour;
    const totalHourlyRate = depreciationHourly + electricityHourly + gasHourly + consumablesHourly + laborHourly;

    let cuttingTimeHours = 0;
    let materialBaseCost = 0;
    let scrapCost = 0;
    let scrapPercentage = 0;

    if (dxfStats) {
      const minutes = dxfStats.totalCutLength / (config.cutting.cuttingSpeed || 1); 
      cuttingTimeHours = minutes / 60;

      // Effective Area logic with Kerf
      const kerf = config.cutting.kerfWidth || 0;
      const rawWidth = dxfStats.maxX - dxfStats.minX;
      const rawHeight = dxfStats.maxY - dxfStats.minY;
      
      const effectiveWidth = rawWidth + kerf;
      const effectiveHeight = rawHeight + kerf;

      const grossAreaM2 = (effectiveWidth * effectiveHeight) / 1_000_000;
      
      // Calculate Net Area with same scale for consistency (assuming dxfStats.netShapeArea is in mm2)
      // Note: netShapeArea is pure geometry, but for cost we pay for the sheet "envelope" around the net part?
      // Actually, Scrap = Gross - Net.
      // But Net should also account for kerf loss?
      // Simplification: Net Area is the area of the finished part.
      // Gross Area is the bounding box area.
      // Scrap is the difference.
      
      const netAreaM2 = (dxfStats.netShapeArea || 0) / 1_000_000;
      const scrapAreaM2 = Math.max(0, grossAreaM2 - netAreaM2);
      
      if (grossAreaM2 > 0) {
          scrapPercentage = (scrapAreaM2 / grossAreaM2) * 100;
      }

      materialBaseCost = netAreaM2 * config.material.costPerSqm;
      scrapCost = scrapAreaM2 * config.material.costPerSqm;
    }

    const materialTotalCost = materialBaseCost + scrapCost;
    const processingCost = cuttingTimeHours * totalHourlyRate;
    const totalJobCost = processingCost + materialTotalCost;

    return {
      depreciationHourly,
      electricityHourly,
      gasHourly,
      consumablesHourly,
      laborHourly,
      totalHourlyRate,
      cuttingTimeHours,
      processingCost,
      materialBaseCost,
      scrapCost,
      materialTotalCost,
      scrapPercentage,
      totalJobCost
    };
  }, [config, dxfStats]);

  const handleGeminiAnalysis = async () => {
    setIsAnalyzing(true);
    const result = await analyzeCostWithGemini(config, breakdown, dxfStats);
    setGeminiAnalysis(result);
    setIsAnalyzing(false);
  };

  const handleSaveToHistory = () => {
      if (!dxfStats) return;
      const newItem: HistoryItem = {
          id: Date.now().toString(),
          timestamp: Date.now(),
          fileName: currentFileName || "Unknown",
          materialType: config.material.type,
          thickness: config.material.thickness,
          totalCost: breakdown.totalJobCost,
          cutLengthMm: dxfStats.totalCutLength
      };
      setHistory(prev => [newItem, ...prev]);
      alert("Job saved to Log.");
  };

  return (
    <div className="min-h-screen bg-[#0f1115] text-slate-300 font-sans selection:bg-amber-500/30">
      {/* Header */}
      <header className="bg-slate-900 border-b border-slate-800 h-16 sticky top-0 z-50 print:hidden">
        <div className="max-w-[1600px] mx-auto px-6 h-full flex items-center justify-between">
          <div className="flex items-center gap-3">
             <div className="w-8 h-8 bg-amber-500 text-slate-900 flex items-center justify-center font-bold text-xl rounded-sm">L</div>
             <h1 className="text-xl font-display font-bold tracking-widest text-white">LASER<span className="text-amber-500">COST</span>_PRO</h1>
          </div>
          
          <nav className="flex bg-slate-800 rounded-sm p-1 gap-1">
              <button onClick={() => setActiveTab('calculator')} className={`px-4 py-1.5 rounded-sm text-sm font-bold font-display uppercase tracking-wider transition-all ${activeTab === 'calculator' ? 'bg-slate-700 text-amber-500 shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}>
                  CALCULATOR
              </button>
              <button onClick={() => setActiveTab('history')} className={`px-4 py-1.5 rounded-sm text-sm font-bold font-display uppercase tracking-wider transition-all ${activeTab === 'history' ? 'bg-slate-700 text-amber-500 shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}>
                  LOGS
              </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-[1600px] mx-auto p-6">
        {activeTab === 'calculator' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 print:block">
            
            {/* LEFT COLUMN - PARAMETERS */}
            <div className="lg:col-span-3 space-y-6 print:hidden h-fit">
                
                <Panel title="JOB PARAMETERS" accent="blue">
                    <InputGroup label="MATERIAL" type="select" options={MATERIAL_TYPES} value={config.material.type} onChange={(v) => updateMaterial('type', v)} />
                    <div className="grid grid-cols-2 gap-3">
                        <InputGroup label="THICKNESS" type="select" options={SHEET_THICKNESSES.map(t=>t.toString())} value={config.material.thickness} onChange={(v) => updateMaterial('thickness', v)} />
                        <InputGroup label="KERF" unit="mm" step="0.1" value={config.cutting.kerfWidth} onChange={(v) => updateCutting('kerfWidth', v)} />
                    </div>
                    <InputGroup label="MAT COST" unit="NPR/m²" step="100" value={config.material.costPerSqm} onChange={(v) => updateMaterial('costPerSqm', v)} />
                    {/* Scrap Input Removed - Auto Calculated */}
                    <div className="grid grid-cols-1 gap-3">
                        <InputGroup label="SPEED" unit="mm/min" step="100" value={config.cutting.cuttingSpeed} onChange={(v) => updateCutting('cuttingSpeed', v)} />
                    </div>
                </Panel>

                <Panel title="MACHINE CONFIG" accent="slate">
                    <InputGroup label="CAPITAL" unit="NPR" step="100000" value={config.machine.capitalCost} onChange={(v) => updateMachine('capitalCost', v)} />
                    <div className="grid grid-cols-2 gap-3">
                        <InputGroup label="LIFE" unit="YR" value={config.machine.lifeYears} onChange={(v) => updateMachine('lifeYears', v)} />
                        <InputGroup label="HRS/YR" unit="HR" step="100" value={config.machine.workingHoursPerYear} onChange={(v) => updateMachine('workingHoursPerYear', v)} />
                    </div>
                </Panel>

                <Panel title="OPERATIONAL RATES" accent="slate">
                    <div className="grid grid-cols-2 gap-3">
                        <InputGroup label="POWER" unit="kW" value={config.power.laserPowerKw} onChange={(v) => updatePower('laserPowerKw', v)} />
                        <InputGroup label="ELEC" unit="NPR" value={config.power.electricityRate} onChange={(v) => updatePower('electricityRate', v)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <InputGroup label="GAS" type="select" options={['O2', 'N2', 'Air']} value={config.gas.type} onChange={(v) => updateGas('type', v)} />
                        <InputGroup label="RATE" unit="NPR" value={config.gas.costPerUnit} onChange={(v) => updateGas('costPerUnit', v)} />
                    </div>
                    <InputGroup label="GAS FLOW" unit="u/hr" value={config.gas.consumptionRate} onChange={(v) => updateGas('consumptionRate', v)} />
                    <div className="grid grid-cols-2 gap-3">
                        <InputGroup label="LABOR" unit="NPR/hr" step="50" value={config.labor.ratePerHour} onChange={(v) => updateLabor('ratePerHour', v)} />
                        <InputGroup label="CONSUM" unit="NPR/hr" step="50" value={config.cutting.consumablesCostPerHour} onChange={(v) => updateCutting('consumablesCostPerHour', v)} />
                    </div>
                </Panel>
            </div>

            {/* RIGHT COLUMN - VISUAL & RESULTS */}
            <div className="lg:col-span-9 space-y-6">
            
                {/* Dashboard Header */}
                <div className="flex flex-col md:flex-row justify-between items-end md:items-center bg-slate-900 border border-slate-700 p-4 rounded-sm print:hidden">
                    <div>
                        <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1">Active Job File</div>
                        <div className="text-xl font-display font-bold text-white tracking-wide">
                            {currentFileName || "NO FILE LOADED"}
                        </div>
                    </div>
                    <div className="flex gap-2 mt-4 md:mt-0">
                        <ActionButton icon={<ResetIcon/>} label="RESET" onClick={handleReset} />
                        <ActionButton icon={<PrinterIcon/>} label="PRINT" onClick={() => window.print()} />
                        <ActionButton icon={<SaveIcon/>} label="SAVE LOG" onClick={handleSaveToHistory} disabled={!dxfStats} accent />
                    </div>
                </div>

                {/* Main Viz Area */}
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                    {/* DXF Viewer takes 2/3 */}
                    <div className="xl:col-span-2 space-y-4">
                         <div className="bg-slate-900 border border-slate-700 p-1 rounded-sm shadow-inner relative">
                            {fileError && (
                                <div className="absolute top-4 left-4 right-4 z-10 p-3 bg-red-900/90 text-red-100 text-xs font-mono border border-red-500 backdrop-blur-sm">
                                    ERROR: {fileError}
                                </div>
                            )}
                            <DxfPreview stats={dxfStats} onDeleteEntities={handleDeleteEntities} />
                            
                            {/* Overlay Upload Button if Empty */}
                            {!dxfStats && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <label className="pointer-events-auto bg-amber-500 hover:bg-amber-400 text-slate-900 px-6 py-3 rounded-sm font-display font-bold text-lg tracking-wider cursor-pointer shadow-lg hover:shadow-amber-500/20 transition-all flex items-center gap-2">
                                        <UploadIcon />
                                        UPLOAD DXF
                                        <input type="file" ref={fileInputRef} accept=".dxf" className="hidden" onChange={handleFileUpload} />
                                    </label>
                                </div>
                            )}
                         </div>

                        {/* Geometry Stats Bar */}
                        {dxfStats && (
                             <div className="grid grid-cols-4 gap-2">
                                <StatBox label="CUT LENGTH" value={(dxfStats.totalCutLength / 1000).toFixed(2)} unit="m" />
                                <StatBox label="RAPID (EST)" value={(dxfStats.totalRapidLength / 1000).toFixed(2)} unit="m" />
                                <StatBox label="SHEET AREA" value={(dxfStats.boundingBoxArea / 1000000).toFixed(3)} unit="m²" />
                                <StatBox label="PART AREA" value={(dxfStats.netShapeArea / 1000000).toFixed(3)} unit="m²" />
                             </div>
                        )}
                    </div>

                    {/* Cost Breakdown takes 1/3 */}
                    <div className="space-y-4">
                        {/* Grand Total Display */}
                        <div className="bg-slate-900 border border-slate-700 p-6 rounded-sm relative overflow-hidden group print:border-slate-300 print:bg-white print:text-black">
                             <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none group-hover:opacity-10 transition-opacity">
                                <svg className="w-24 h-24 text-amber-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>
                             </div>
                             <div className="text-xs font-mono text-slate-500 uppercase tracking-widest mb-2">Estimated Job Cost</div>
                             <div className="text-4xl font-display font-bold text-amber-500 tracking-tight flex items-baseline gap-1">
                                <span className="text-lg text-slate-500 font-sans">NPR</span>
                                {breakdown.totalJobCost.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                             </div>
                             
                             <div className="mt-6 pt-4 border-t border-slate-800 space-y-3">
                                <Row label="PROCESSING" value={breakdown.processingCost} sub={`(${(breakdown.cuttingTimeHours * 60).toFixed(1)} min)`} />
                                <Row label="MATERIAL BASE" value={breakdown.materialBaseCost} sub="(Net)" />
                                <Row label="SCRAP COST" value={breakdown.scrapCost} sub={`${breakdown.scrapPercentage.toFixed(1)}%`} />
                                <div className="border-t border-dashed border-slate-800 my-2"></div>
                                <Row label="TOTAL HOURLY" value={breakdown.totalHourlyRate} />
                             </div>
                        </div>

                        {/* Breakdown Small */}
                        <div className="bg-slate-800 p-4 rounded-sm text-xs space-y-2 font-mono text-slate-400 border border-slate-700">
                             <div className="flex justify-between"><span>MACHINE DEPR.</span><span>{breakdown.depreciationHourly.toFixed(0)} /hr</span></div>
                             <div className="flex justify-between"><span>POWER</span><span>{breakdown.electricityHourly.toFixed(0)} /hr</span></div>
                             <div className="flex justify-between"><span>GAS</span><span>{breakdown.gasHourly.toFixed(0)} /hr</span></div>
                             <div className="flex justify-between"><span>LABOR</span><span>{breakdown.laborHourly.toFixed(0)} /hr</span></div>
                        </div>

                         {/* AI Action */}
                         <button 
                            onClick={handleGeminiAnalysis}
                            disabled={isAnalyzing || !dxfStats}
                            className={`w-full py-3 px-4 rounded-sm font-display font-bold tracking-wider text-sm flex items-center justify-center gap-2 transition-all border ${
                                isAnalyzing || !dxfStats
                                ? 'bg-slate-800 text-slate-600 border-slate-700 cursor-not-allowed'
                                : 'bg-indigo-900/50 hover:bg-indigo-900 text-indigo-200 border-indigo-700/50 hover:border-indigo-500 shadow-lg shadow-indigo-900/20'
                            }`}
                        >
                            <SparklesIcon />
                            {isAnalyzing ? 'ANALYZING...' : 'AI COST OPTIMIZATION'}
                        </button>
                    </div>
                </div>

                {/* AI Results */}
                {geminiAnalysis && (
                    <div className="bg-slate-900 border border-indigo-500/30 p-6 rounded-sm relative print:hidden">
                        <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
                        <h3 className="text-indigo-400 font-display font-bold text-lg mb-4 flex items-center gap-2">
                            <SparklesIcon /> AI ANALYSIS REPORT
                        </h3>
                         <div className="prose prose-invert prose-sm max-w-none text-slate-300 font-sans">
                            <div dangerouslySetInnerHTML={{ __html: geminiAnalysis.replace(/\n/g, '<br/>') }} />
                        </div>
                    </div>
                )}
            </div>
        </div>
        ) : (
            // HISTORY TAB
             <div className="bg-slate-900 border border-slate-800 rounded-sm overflow-hidden">
                <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
                    <h2 className="text-lg font-display font-bold text-slate-200 tracking-wider">OPERATION LOGS</h2>
                    <button onClick={() => { if(confirm('Clear logs?')) setHistory([]) }} className="text-red-500 text-xs font-mono hover:text-red-400 uppercase tracking-widest">[ CLEAR ALL ]</button>
                </div>
                {history.length === 0 ? (
                    <div className="p-12 text-center text-slate-600 font-mono text-sm">NO DATA LOGGED</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left text-slate-400 font-mono">
                            <thead className="text-xs text-slate-500 uppercase bg-slate-950 border-b border-slate-800">
                                <tr>
                                    <th className="px-6 py-3 tracking-wider">Timestamp</th>
                                    <th className="px-6 py-3 tracking-wider">File</th>
                                    <th className="px-6 py-3 tracking-wider">Mat / Thk</th>
                                    <th className="px-6 py-3 text-right tracking-wider">Len (m)</th>
                                    <th className="px-6 py-3 text-right tracking-wider">Cost</th>
                                    <th className="px-6 py-3 text-center"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800">
                                {history.map((item) => (
                                    <tr key={item.id} className="hover:bg-slate-800/50 transition-colors">
                                        <td className="px-6 py-3">{new Date(item.timestamp).toLocaleDateString()} <span className="text-slate-600 text-xs">{new Date(item.timestamp).toLocaleTimeString()}</span></td>
                                        <td className="px-6 py-3 text-slate-200">{item.fileName}</td>
                                        <td className="px-6 py-3"><span className="text-amber-500">{item.materialType}</span> <span className="text-slate-600">/</span> {item.thickness}mm</td>
                                        <td className="px-6 py-3 text-right">{(item.cutLengthMm / 1000).toFixed(2)}</td>
                                        <td className="px-6 py-3 text-right font-bold text-slate-200">NPR {item.totalCost.toLocaleString('en-NP', { maximumFractionDigits: 0 })}</td>
                                        <td className="px-6 py-3 text-center">
                                            <button onClick={() => setHistory(prev => prev.filter(h => h.id !== item.id))} className="text-slate-600 hover:text-red-500 transition-colors">
                                                <TrashIcon />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        )}
      </div>

      <footer className="border-t border-slate-800 mt-12 py-6 bg-slate-950 text-center">
         <p className="text-slate-600 text-xs font-mono">LASER COST PRO v1.0.0 // SYSTEM READY</p>
      </footer>
    </div>
  );
};

// --- UI Components ---

const Panel: React.FC<{title: string, accent: 'blue'|'slate', children: React.ReactNode}> = ({title, accent, children}) => (
    <div className={`bg-slate-900 border rounded-sm overflow-hidden ${accent === 'blue' ? 'border-amber-500/20' : 'border-slate-700'}`}>
        <div className={`px-4 py-2 border-b text-xs font-bold font-display tracking-widest uppercase flex justify-between items-center ${
            accent === 'blue' ? 'bg-amber-900/10 text-amber-500 border-amber-500/20' : 'bg-slate-800 text-slate-400 border-slate-700'
        }`}>
           {title}
           <div className={`w-2 h-2 rounded-full ${accent === 'blue' ? 'bg-amber-500 animate-pulse' : 'bg-slate-600'}`}></div>
        </div>
        <div className="p-4">
            {children}
        </div>
    </div>
);

const ActionButton: React.FC<{icon: React.ReactNode, label: string, onClick: () => void, disabled?: boolean, accent?: boolean}> = ({icon, label, onClick, disabled, accent}) => (
    <button 
        onClick={onClick} 
        disabled={disabled}
        className={`flex items-center gap-2 px-4 py-2 rounded-sm font-display font-bold text-xs tracking-wider transition-all border ${
            disabled 
             ? 'opacity-50 cursor-not-allowed border-transparent text-slate-500' 
             : accent 
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-900 border-amber-500' 
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-600 hover:border-slate-500'
        }`}
    >
        {icon}
        {label}
    </button>
);

const StatBox: React.FC<{label: string, value: string, unit: string}> = ({label, value, unit}) => (
    <div className="bg-slate-800 p-2 rounded-sm border border-slate-700 text-center">
        <div className="text-[10px] text-slate-500 font-mono uppercase mb-1">{label}</div>
        <div className="text-lg font-bold font-mono text-slate-200 leading-none">
            {value}<span className="text-[10px] text-slate-500 ml-0.5">{unit}</span>
        </div>
    </div>
);

const Row: React.FC<{label: string, value: number, sub?: string}> = ({label, value, sub}) => (
    <div className="flex justify-between items-end border-b border-slate-800/50 pb-1 last:border-0">
        <div className="text-xs font-bold text-slate-500">{label} {sub && <span className="text-slate-600 font-normal ml-1 text-[10px]">{sub}</span>}</div>
        <div className="text-sm font-mono text-slate-300">NPR {value.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
    </div>
);

export default App;