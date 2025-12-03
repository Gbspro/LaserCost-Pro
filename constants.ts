import { GlobalConfig } from './types';

export const DEFAULT_CONFIG: GlobalConfig = {
  machine: {
    capitalCost: 5000000,
    lifeYears: 10,
    workingHoursPerYear: 2000,
  },
  power: {
    laserPowerKw: 15, // Total consumption approx
    electricityRate: 12,
  },
  gas: {
    type: 'O2',
    costPerUnit: 200,
    consumptionRate: 2,
  },
  labor: {
    ratePerHour: 500,
  },
  material: {
    type: 'Mild Steel (MS)',
    thickness: 2,
    costPerSqm: 1500,
  },
  cutting: {
    cuttingSpeed: 2500, // mm/min default
    consumablesCostPerHour: 300,
    kerfWidth: 0.2, // mm
  },
};

export const MATERIAL_TYPES = [
  'Mild Steel (MS)',
  'Stainless Steel (SS)',
  'Aluminum',
  'Galvanized Steel',
  'Copper',
  'Brass'
];

export const SHEET_THICKNESSES = [
  0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20
];