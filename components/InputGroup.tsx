import React, { useState, useEffect } from 'react';

interface InputGroupProps {
  label: string;
  unit?: string;
  value: number | string;
  onChange: (val: string) => void;
  type?: 'number' | 'text' | 'select';
  options?: string[];
  step?: string;
  placeholder?: string;
}

export const InputGroup: React.FC<InputGroupProps> = ({ 
  label, unit, value, onChange, type = 'number', options, step = "1", placeholder
}) => {
  const [localValue, setLocalValue] = useState(value?.toString() || "");

  useEffect(() => {
    if (type === 'select') {
      setLocalValue(value.toString());
      return;
    }
    const parentNum = parseFloat(value.toString());
    const localNum = parseFloat(localValue);
    if (parentNum !== localNum && !(isNaN(parentNum) && isNaN(localNum))) {
      setLocalValue(value.toString());
    }
  }, [value, type]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const val = e.target.value;
    setLocalValue(val);
    onChange(val);
  };

  const increment = () => {
    const current = parseFloat(localValue) || 0;
    const stepVal = parseFloat(step) || 1;
    const newVal = (current + stepVal).toFixed(step.includes('.') ? step.split('.')[1].length : 0);
    setLocalValue(newVal);
    onChange(newVal);
  };

  const decrement = () => {
    const current = parseFloat(localValue) || 0;
    const stepVal = parseFloat(step) || 1;
    const newVal = (current - stepVal).toFixed(step.includes('.') ? step.split('.')[1].length : 0);
    setLocalValue(newVal);
    onChange(newVal);
  };

  return (
    <div className="flex flex-col gap-1 mb-4">
      <label className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">
        {label}
      </label>
      <div className="relative flex items-stretch">
        {type === 'select' ? (
          <div className="relative w-full">
            <select 
              className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-none p-2.5 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none appearance-none font-mono"
              value={localValue}
              onChange={handleChange}
            >
              {options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
            </select>
            <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-slate-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </div>
          </div>
        ) : (
          <div className="flex w-full border border-slate-700 bg-slate-900 group focus-within:border-amber-500 transition-colors">
            <button 
                type="button"
                onClick={decrement}
                className="px-2 bg-slate-800 text-slate-400 hover:text-amber-500 hover:bg-slate-700 border-r border-slate-700 transition-colors"
                tabIndex={-1}
            >
                -
            </button>
            <input 
              type={type}
              step={step}
              className="w-full bg-transparent text-slate-200 text-sm p-2 text-center outline-none font-mono placeholder-slate-600 appearance-none"
              value={localValue}
              onChange={handleChange}
              placeholder={placeholder}
            />
             <button 
                type="button"
                onClick={increment}
                className="px-2 bg-slate-800 text-slate-400 hover:text-amber-500 hover:bg-slate-700 border-l border-slate-700 transition-colors"
                tabIndex={-1}
            >
                +
            </button>
          </div>
        )}
        {unit && (
          <div className="absolute -right-0 -top-5 text-[10px] text-amber-500 font-mono bg-slate-900/50 px-1">
            [{unit}]
          </div>
        )}
      </div>
    </div>
  );
};