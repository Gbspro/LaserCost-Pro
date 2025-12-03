import React, { useRef, useEffect, useState, MouseEvent } from 'react';
import { DxfStats, SimpleEntity } from '../types';

interface DxfPreviewProps {
  stats: DxfStats | null;
  onDeleteEntities?: (indices: number[]) => void;
}

export const DxfPreview: React.FC<DxfPreviewProps> = ({ stats, onDeleteEntities }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Viewport State
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });
  
  // Selection State
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());

  // Refs for accessing state in non-React event listener
  const scaleRef = useRef(scale);
  const offsetRef = useRef(offset);

  useEffect(() => {
    scaleRef.current = scale;
    offsetRef.current = offset;
  }, [scale, offset]);

  // Reset view when stats change (new file loaded)
  useEffect(() => {
    if (stats) {
      fitToScreen();
      setSelectedIndices(new Set());
    } else {
        setScale(1);
        setOffset({ x: 0, y: 0 });
    }
  }, [stats?.totalCutLength, stats?.entityCount]);

  // Non-passive wheel listener to prevent window scroll
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      
      const currentScale = scaleRef.current;
      const currentOffset = offsetRef.current;

      const zoomSensitivity = 0.001;
      const delta = -e.deltaY * zoomSensitivity;
      const zoomFactor = 1 + delta;
      
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const height = canvas.height;
      
      const worldX = (mouseX - currentOffset.x) / currentScale;
      const worldY = (height - mouseY - currentOffset.y) / currentScale;

      const newScale = Math.max(0.01, currentScale * zoomFactor);

      const newOffsetX = mouseX - (worldX * newScale);
      const newOffsetY = (height - mouseY) - (worldY * newScale);

      setScale(newScale);
      setOffset({ x: newOffsetX, y: newOffsetY });
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Draw Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Draw Grid Background
    drawGridBackground(ctx, width, height);

    if (!stats) return;

    // Draw Origin Axes
    drawOrigin(ctx, width, height, scale, offset);

    // Draw Entities
    stats.entities.forEach((ent, index) => {
      const isSelected = selectedIndices.has(index);
      ctx.beginPath();
      
      // Style
      ctx.lineWidth = isSelected ? 3 / scale : 1.5 / scale;
      ctx.strokeStyle = isSelected ? '#F59E0B' : '#0EA5E9'; // Amber-500 : Sky-500
      
      // To perform path ops correctly with transform, we use ctx transform
      ctx.save();
      // Apply transform: translate then scale
      ctx.translate(offset.x, height - offset.y);
      ctx.scale(scale, -scale);

      drawEntityPath(ctx, ent);
      
      ctx.restore();
      ctx.stroke();
    });

    // Draw Bounding Box
    if (stats.minX !== Infinity) {
        ctx.save();
        ctx.translate(offset.x, height - offset.y);
        ctx.scale(scale, -scale);
        
        ctx.strokeStyle = '#475569'; // Slate-600
        ctx.lineWidth = 1 / scale;
        ctx.setLineDash([5 / scale, 5 / scale]);
        ctx.strokeRect(stats.minX, stats.minY, stats.maxX - stats.minX, stats.maxY - stats.minY);
        
        ctx.restore();
    }

  }, [stats, scale, offset, selectedIndices]);

  // Keyboard Shortcuts (Delete)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIndices.size > 0) {
        if (onDeleteEntities) {
            onDeleteEntities(Array.from(selectedIndices));
            setSelectedIndices(new Set());
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndices, onDeleteEntities]);

  // --- Logic ---

  const fitToScreen = () => {
    if (!stats || !canvasRef.current) return;
    const canvas = canvasRef.current;
    
    // Stats bounds
    const contentW = stats.maxX - stats.minX;
    const contentH = stats.maxY - stats.minY;
    
    // Add 10% padding
    const padding = 40;
    const availW = canvas.width - padding * 2;
    const availH = canvas.height - padding * 2;

    if (contentW === 0 || contentH === 0) return;

    const scaleX = availW / contentW;
    const scaleY = availH / contentH;
    const newScale = Math.min(scaleX, scaleY);

    const worldCenterX = (stats.minX + stats.maxX) / 2;
    const worldCenterY = (stats.minY + stats.maxY) / 2;

    const newOffsetX = (canvas.width / 2) - (worldCenterX * newScale);
    const newOffsetY = (canvas.height / 2) - (worldCenterY * newScale);

    setScale(newScale);
    setOffset({ x: newOffsetX, y: newOffsetY });
  };

  const handleMouseDown = (e: MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (e.button === 0 || e.button === 1) { // Left or Middle
      setIsDragging(true);
      setLastMousePos({ x, y });
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (isDragging) {
      const dx = x - lastMousePos.x;
      const dy = y - lastMousePos.y; 
      
      setOffset(prev => ({
        x: prev.x + dx,
        y: prev.y - dy 
      }));
      setLastMousePos({ x, y });
    }
  };

  const handleMouseUp = (e: MouseEvent) => {
    setIsDragging(false);
    
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dist = Math.sqrt(Math.pow(x - lastMousePos.x, 2) + Math.pow(y - lastMousePos.y, 2));

    if (dist < 5 && e.button === 0 && stats) {
        handleSelection(x, y);
    }
  };

  const handleSelection = (screenX: number, screenY: number) => {
      if (!stats) return;
      
      const height = canvasRef.current!.height;
      const clickWx = (screenX - offset.x) / scale;
      const clickWy = (height - screenY - offset.y) / scale;

      const tolerance = 10 / scale;

      let closestIdx = -1;
      let minDst = tolerance;

      stats.entities.forEach((ent, idx) => {
          const d = distToEntity(clickWx, clickWy, ent);
          if (d < minDst) {
              minDst = d;
              closestIdx = idx;
          }
      });

      if (closestIdx !== -1) {
          setSelectedIndices(prev => {
              const next = new Set(prev);
              if (next.has(closestIdx)) next.delete(closestIdx);
              else next.add(closestIdx);
              return next;
          });
      } else {
          setSelectedIndices(new Set());
      }
  };

  const deleteSelected = () => {
      if(selectedIndices.size > 0 && onDeleteEntities) {
          onDeleteEntities(Array.from(selectedIndices));
          setSelectedIndices(new Set());
      }
  };

  if (!stats) {
    return (
      <div className="w-full h-[400px] bg-slate-900 border-2 border-dashed border-slate-700 rounded-sm flex flex-col items-center justify-center text-slate-500 font-mono">
        <svg className="w-16 h-16 mb-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
        <p className="mb-2 text-lg">NO DXF DATA</p>
        <span className="text-xs tracking-widest uppercase">Load a file to visualize</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col border border-slate-700 bg-slate-900 rounded-sm shadow-2xl" ref={containerRef}>
      <div className="relative group overflow-hidden">
        <canvas 
            ref={canvasRef} 
            width={containerRef.current ? containerRef.current.clientWidth : 800} 
            height={400} 
            className="w-full h-[400px] object-cover block cursor-crosshair active:cursor-grabbing bg-[#0f172a]"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => setIsDragging(false)}
        />
        
        {/* HUD Info */}
        <div className="absolute top-2 left-2 bg-slate-900/90 border border-slate-700 text-slate-400 text-[10px] px-2 py-1 font-mono pointer-events-none select-none">
            <div>W: {(stats.maxX - stats.minX).toFixed(1)} mm</div>
            <div>H: {(stats.maxY - stats.minY).toFixed(1)} mm</div>
            <div>ENT: {stats.entityCount}</div>
            <div>ZM: {scale.toFixed(2)}x</div>
        </div>
      </div>

      {/* Control Bar (Industrial) */}
      <div className="bg-slate-800 border-t border-slate-700 p-2 flex items-center justify-between gap-2">
         <div className="flex items-center gap-1">
             <button type="button" onClick={() => setScale(s => s / 1.2)} className="bg-slate-700 hover:bg-slate-600 active:bg-slate-900 text-slate-300 p-2 rounded-sm border-b-2 border-slate-900 active:border-t-2 active:border-b-0 transition-all w-10 h-10 flex items-center justify-center font-bold" title="Zoom Out">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
             </button>
             <button type="button" onClick={() => setScale(s => s * 1.2)} className="bg-slate-700 hover:bg-slate-600 active:bg-slate-900 text-slate-300 p-2 rounded-sm border-b-2 border-slate-900 active:border-t-2 active:border-b-0 transition-all w-10 h-10 flex items-center justify-center font-bold" title="Zoom In">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
             </button>
             <button type="button" onClick={fitToScreen} className="bg-slate-700 hover:bg-slate-600 active:bg-slate-900 text-slate-300 px-3 h-10 rounded-sm border-b-2 border-slate-900 active:border-t-2 active:border-b-0 transition-all font-display font-bold text-sm tracking-wider" title="Fit to Screen">
                FIT VIEW
             </button>
         </div>

         {selectedIndices.size > 0 ? (
            <div className="flex items-center gap-2 animate-pulse">
                <span className="text-amber-500 font-mono text-xs">{selectedIndices.size} ITEM(S)</span>
                <button type="button" onClick={deleteSelected} className="bg-red-900 hover:bg-red-700 text-red-100 px-4 h-10 rounded-sm border border-red-700 font-display font-bold tracking-wider text-sm flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    DELETE
                </button>
            </div>
         ) : (
            <div className="text-slate-600 text-xs font-mono px-2">
                DRAG TO PAN • SCROLL TO ZOOM
            </div>
         )}
      </div>
    </div>
  );
};

// --- Utils & Drawing Helpers ---

function drawGridBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.strokeStyle = '#1e293b'; // Slate-800
    ctx.lineWidth = 1;
    ctx.beginPath();
    
    const step = 40;
    
    for (let x = 0; x < w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
    }
    for (let y = 0; y < h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
    }
    ctx.stroke();
}

function drawOrigin(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number, offset: {x:number, y:number}) {
    const originX = offset.x;
    const originY = h - offset.y;
    
    // Axes Lines
    ctx.beginPath();
    ctx.strokeStyle = '#64748b'; // Slate-500
    ctx.lineWidth = 1;
    ctx.moveTo(0, originY);
    ctx.lineTo(w, originY);
    ctx.moveTo(originX, 0);
    ctx.lineTo(originX, h);
    ctx.stroke();

    // Arrows
    ctx.lineWidth = 2;
    // X - Red
    ctx.beginPath();
    ctx.strokeStyle = '#ef4444'; 
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + 30, originY);
    ctx.stroke();
    // Y - Green
    ctx.beginPath();
    ctx.strokeStyle = '#22c55e';
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX, originY - 30);
    ctx.stroke();
}

function drawEntityPath(ctx: CanvasRenderingContext2D, ent: SimpleEntity) {
    if (ent.type === 'LINE' && ent.points) {
      ctx.moveTo(ent.points[0].x, ent.points[0].y);
      ctx.lineTo(ent.points[1].x, ent.points[1].y);
    } else if (ent.type === 'CIRCLE' && ent.center && ent.radius) {
      ctx.arc(ent.center.x, ent.center.y, ent.radius, 0, 2 * Math.PI);
    } else if (ent.type === 'ARC' && ent.center && ent.radius) {
      const start = (ent.startAngle || 0) * Math.PI / 180;
      const end = (ent.endAngle || 0) * Math.PI / 180;
      ctx.arc(ent.center.x, ent.center.y, ent.radius, start, end);
    } else if (ent.type === 'LWPOLYLINE' && ent.points) {
      ent.points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
    }
}

function distToEntity(px: number, py: number, ent: SimpleEntity): number {
    if (ent.type === 'LINE' && ent.points) {
        return distToSegment(px, py, ent.points[0].x, ent.points[0].y, ent.points[1].x, ent.points[1].y);
    } 
    if ((ent.type === 'CIRCLE' || ent.type === 'ARC') && ent.center && ent.radius) {
        const distToCenter = Math.sqrt(Math.pow(px - ent.center.x, 2) + Math.pow(py - ent.center.y, 2));
        return Math.abs(distToCenter - ent.radius);
    }
    if (ent.type === 'LWPOLYLINE' && ent.points) {
        let minDist = Infinity;
        for (let i = 0; i < ent.points.length - 1; i++) {
            const d = distToSegment(px, py, ent.points[i].x, ent.points[i].y, ent.points[i+1].x, ent.points[i+1].y);
            if (d < minDist) minDist = d;
        }
        return minDist;
    }
    return Infinity;
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
    const l2 = (x1 - x2) ** 2 + (y1 - y2) ** 2;
    if (l2 === 0) return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.sqrt((px - (x1 + t * (x2 - x1))) ** 2 + (py - (y1 + t * (y2 - y1))) ** 2);
}