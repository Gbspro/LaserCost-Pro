export interface MachineParams {
  capitalCost: number; // NPR
  lifeYears: number;
  workingHoursPerYear: number;
}

export interface PowerParams {
  laserPowerKw: number;
  electricityRate: number; // NPR per kWh
}

export interface GasParams {
  type: 'O2' | 'N2' | 'Air';
  costPerUnit: number; // NPR
  consumptionRate: number; // Unit/hr
}

export interface LaborParams {
  ratePerHour: number; // NPR
}

export interface MaterialParams {
  type: string;       // e.g., 'Mild Steel', 'Stainless Steel'
  thickness: number;  // mm
  costPerSqm: number; // NPR per m^2
  // scrapAllowancePct removed, calculated automatically
}

export interface CuttingParams {
  cuttingSpeed: number; // mm/min
  consumablesCostPerHour: number; // NPR
  kerfWidth: number; // mm
}

export interface GlobalConfig {
  machine: MachineParams;
  power: PowerParams;
  gas: GasParams;
  labor: LaborParams;
  material: MaterialParams;
  cutting: CuttingParams;
}

export interface DxfStats {
  totalCutLength: number; // mm
  totalRapidLength: number; // mm (Estimated rapid travel)
  boundingBoxArea: number; // mm^2 (Gross Area)
  netShapeArea: number; // mm^2 (Net Part Area)
  entityCount: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  entities: SimpleEntity[];
}

export type EntityType = 'LINE' | 'CIRCLE' | 'ARC' | 'LWPOLYLINE';

export interface SimpleEntity {
  type: EntityType;
  points: { x: number; y: number }[]; // For lines/polylines
  center?: { x: number; y: number }; // For circles/arcs
  radius?: number;
  startAngle?: number;
  endAngle?: number;
}

export interface CostBreakdown {
  depreciationHourly: number;
  electricityHourly: number;
  gasHourly: number;
  consumablesHourly: number;
  laborHourly: number;
  totalHourlyRate: number;
  
  cuttingTimeHours: number;
  processingCost: number;
  materialBaseCost: number; // Cost of Net Area
  scrapCost: number; // Cost of wasted material
  materialTotalCost: number; // Total Sheet Cost used
  scrapPercentage: number; // Calculated %
  totalJobCost: number;
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  fileName: string;
  materialType: string;
  thickness: number;
  totalCost: number;
  cutLengthMm: number;
}