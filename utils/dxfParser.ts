import { DxfStats, SimpleEntity, EntityType } from '../types';

// Helper to parse DXF group codes
const parseGroupCodes = (text: string): { code: number; value: string }[] => {
  const lines = text.split(/\r\n|\r|\n/);
  const groups: { code: number; value: string }[] = [];
  
  for (let i = 0; i < lines.length - 1; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    const value = lines[i + 1].trim();
    if (!isNaN(code)) {
      groups.push({ code, value });
    }
  }
  return groups;
};

// --- Area Calculation Helpers ---

interface ClosedShape {
  area: number;
  points: { x: number, y: number }[]; // Sampled points for containment test
  bounds: { minX: number, minY: number, maxX: number, maxY: number };
  isHole: boolean;
}

const getEntityArea = (ent: SimpleEntity): number => {
  if (ent.type === 'CIRCLE' && ent.radius) {
    return Math.PI * ent.radius * ent.radius;
  }
  if (ent.type === 'LWPOLYLINE' && ent.points && ent.points.length > 2) {
    // Shoelace Formula
    let area = 0;
    const n = ent.points.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += ent.points[i].x * ent.points[j].y;
      area -= ent.points[j].x * ent.points[i].y;
    }
    return Math.abs(area) / 2;
  }
  return 0;
};

// Generate sample points for polygon containment test
const getShapePoints = (ent: SimpleEntity): { x: number, y: number }[] => {
    if (ent.type === 'LWPOLYLINE' && ent.points) return ent.points;
    if (ent.type === 'CIRCLE' && ent.center && ent.radius) {
        // Approximate circle with 16 points for bounding/test
        const points = [];
        for(let i=0; i<16; i++) {
            const ang = (i / 16) * 2 * Math.PI;
            points.push({
                x: ent.center.x + ent.radius * Math.cos(ang),
                y: ent.center.y + ent.radius * Math.sin(ang)
            });
        }
        return points;
    }
    return [];
};

// Check if a point is inside a polygon (Ray Casting algorithm)
const isPointInPolygon = (p: {x:number, y:number}, polygon: {x:number, y:number}[]) => {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;
        
        const intersect = ((yi > p.y) !== (yj > p.y))
            && (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
};

export const calculateStatsFromEntities = (entities: SimpleEntity[]): DxfStats => {
  let totalCutLength = 0;
  let totalRapidLength = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  
  // For rapid travel estimation
  let currentX = 0;
  let currentY = 0;

  // For Area Calculation
  const potentialShapes: ClosedShape[] = [];

  entities.forEach(ent => {
    let startX = 0, startY = 0;
    let endX = 0, endY = 0;
    
    // Determine start/end of entity for rapid calc
    if (ent.type === 'LINE' && ent.points?.length === 2) {
      startX = ent.points[0].x;
      startY = ent.points[0].y;
      endX = ent.points[1].x;
      endY = ent.points[1].y;
    } else if (ent.type === 'LWPOLYLINE' && ent.points?.length) {
      startX = ent.points[0].x;
      startY = ent.points[0].y;
      endX = ent.points[ent.points.length - 1].x;
      endY = ent.points[ent.points.length - 1].y;
    } else if ((ent.type === 'CIRCLE' || ent.type === 'ARC') && ent.center && ent.radius) {
       const sAng = (ent.startAngle || 0) * Math.PI / 180;
       const eAng = (ent.endAngle || 0) * Math.PI / 180;
       startX = ent.center.x + ent.radius * Math.cos(sAng);
       startY = ent.center.y + ent.radius * Math.sin(sAng);
       
       if (ent.type === 'CIRCLE') {
           endX = startX;
           endY = startY;
       } else {
           endX = ent.center.x + ent.radius * Math.cos(eAng);
           endY = ent.center.y + ent.radius * Math.sin(eAng);
       }
    }

    // Add Rapid Move Distance
    const rapidDist = Math.sqrt(Math.pow(startX - currentX, 2) + Math.pow(startY - currentY, 2));
    totalRapidLength += rapidDist;

    // Length calc & Bounds
    if (ent.type === 'LINE' && ent.points.length === 2) {
      const d = Math.sqrt(Math.pow(ent.points[1].x - ent.points[0].x, 2) + Math.pow(ent.points[1].y - ent.points[0].y, 2));
      totalCutLength += d;
      updateBounds(ent.points[0].x, ent.points[0].y);
      updateBounds(ent.points[1].x, ent.points[1].y);
    } else if (ent.type === 'CIRCLE' && ent.radius) {
      totalCutLength += 2 * Math.PI * ent.radius;
      if (ent.center) {
        updateBounds(ent.center.x - ent.radius, ent.center.y - ent.radius);
        updateBounds(ent.center.x + ent.radius, ent.center.y + ent.radius);
      }
      // Collect shape
      const area = getEntityArea(ent);
      if (area > 0 && ent.center) {
          potentialShapes.push({
              area,
              points: getShapePoints(ent),
              bounds: {
                  minX: ent.center.x - ent.radius!,
                  minY: ent.center.y - ent.radius!,
                  maxX: ent.center.x + ent.radius!,
                  maxY: ent.center.y + ent.radius!
              },
              isHole: false
          });
      }
    } else if (ent.type === 'ARC' && ent.radius && ent.startAngle !== undefined && ent.endAngle !== undefined) {
      let diff = ent.endAngle - ent.startAngle;
      if (diff < 0) diff += 360;
      const radians = (diff * Math.PI) / 180;
      totalCutLength += ent.radius * radians;
      if (ent.center) {
          updateBounds(ent.center.x - ent.radius, ent.center.y - ent.radius);
          updateBounds(ent.center.x + ent.radius, ent.center.y + ent.radius);
      }
    } else if (ent.type === 'LWPOLYLINE' && ent.points.length > 1) {
      for (let k = 0; k < ent.points.length - 1; k++) {
         const d = Math.sqrt(Math.pow(ent.points[k+1].x - ent.points[k].x, 2) + Math.pow(ent.points[k+1].y - ent.points[k].y, 2));
         totalCutLength += d;
         updateBounds(ent.points[k].x, ent.points[k].y);
      }
      // Check if closed
      const first = ent.points[0];
      const last = ent.points[ent.points.length-1];
      const isClosed = Math.abs(first.x - last.x) < 0.001 && Math.abs(first.y - last.y) < 0.001;
      
      if (isClosed) {
          // Add closing segment length if not already there (often in DXF points are explicit loop)
          // Actually DXF usually repeats the point if explicitly closed or uses flag.
          // For calculation we trust points.
          
          const area = getEntityArea(ent);
          if (area > 0) {
              // Calculate Polyline Bounds locally
              let lx=Infinity, ly=Infinity, hx=-Infinity, hy=-Infinity;
              ent.points.forEach(p => {
                  if(p.x<lx) lx=p.x; if(p.y<ly) ly=p.y;
                  if(p.x>hx) hx=p.x; if(p.y>hy) hy=p.y;
              });
              
              potentialShapes.push({
                  area,
                  points: ent.points,
                  bounds: { minX: lx, minY: ly, maxX: hx, maxY: hy },
                  isHole: false
              });
          }
      }
      updateBounds(last.x, last.y);
    }

    // Update cursor
    currentX = endX;
    currentY = endY;
  });

  // --- Calculate Net Area (Nesting Logic) ---
  // Sort shapes by area descending (largest first)
  potentialShapes.sort((a, b) => b.area - a.area);
  
  // Determine holes
  // Simple Even-Odd rule:
  // Level 0: Outer Part (+Area)
  // Level 1: Hole (-Area)
  // Level 2: Island (+Area) ...
  
  for (let i = 0; i < potentialShapes.length; i++) {
      const inner = potentialShapes[i];
      let depth = 0;
      
      // Check how many shapes completely contain this shape
      for (let j = 0; j < potentialShapes.length; j++) {
          if (i === j) continue;
          const outer = potentialShapes[j];
          
          // Fast fail: Bounding box check
          if (inner.bounds.minX >= outer.bounds.minX && inner.bounds.maxX <= outer.bounds.maxX &&
              inner.bounds.minY >= outer.bounds.minY && inner.bounds.maxY <= outer.bounds.maxY) {
               // Detailed check: Is the first point of inner inside outer?
               if (inner.points.length > 0 && isPointInPolygon(inner.points[0], outer.points)) {
                   depth++;
               }
          }
      }
      
      // If depth is odd (1, 3...), it's a hole. Even (0, 2...) is a body.
      if (depth % 2 !== 0) {
          inner.isHole = true;
      }
  }

  let netShapeArea = 0;
  potentialShapes.forEach(s => {
      if (s.isHole) netShapeArea -= s.area;
      else netShapeArea += s.area;
  });

  // Handle case with no entities
  if (minX === Infinity) { minX=0; maxX=0; minY=0; maxY=0; }

  const width = maxX - minX;
  const height = maxY - minY;
  const boundingBoxArea = width * height;

  // Fallback if netArea is negative or zero (e.g. open lines only), use box?
  // No, if open lines, area is 0.
  
  return {
    totalCutLength,
    totalRapidLength,
    boundingBoxArea,
    netShapeArea: Math.max(0, netShapeArea),
    entityCount: entities.length,
    minX, minY, maxX, maxY,
    entities
  };

  function updateBounds(x: number, y: number) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
};

export const parseDxfText = (text: string): DxfStats => {
  const groups = parseGroupCodes(text);
  const entities: SimpleEntity[] = [];
  
  let currentEntity: Partial<SimpleEntity> | null = null;
  let currentType = '';
  let inEntitiesSection = false;
  
  let polylinePoints: { x: number; y: number }[] = [];
  let polylineClosed = false; // Flag 70

  for (let i = 0; i < groups.length; i++) {
    const { code, value } = groups[i];

    if (code === 0 && value === 'SECTION') {
       if (groups[i+1]?.code === 2 && groups[i+1]?.value === 'ENTITIES') {
         inEntitiesSection = true;
         i++; 
       }
       continue;
    }
    
    if (code === 0 && value === 'ENDSEC') {
      inEntitiesSection = false;
      if (currentEntity && currentType) {
         finalizeEntity(entities, currentType, currentEntity, polylinePoints, polylineClosed);
         currentEntity = null;
         polylinePoints = [];
      }
      continue;
    }

    if (!inEntitiesSection) continue;

    if (code === 0) {
      if (currentEntity && currentType) {
        finalizeEntity(entities, currentType, currentEntity, polylinePoints, polylineClosed);
      }
      
      currentType = value;
      currentEntity = {};
      polylinePoints = [];
      polylineClosed = false;
      
      if (['LINE', 'CIRCLE', 'ARC', 'LWPOLYLINE'].includes(currentType)) {
          // valid entity
      } else {
        currentType = ''; // ignore
      }
    } else if (currentType && currentEntity) {
      switch (currentType) {
        case 'LINE':
          if (code === 10) currentEntity.points = [{ x: parseFloat(value), y: 0 }];
          if (code === 20 && currentEntity.points) currentEntity.points[0].y = parseFloat(value);
          if (code === 11) {
             if(!currentEntity.points) currentEntity.points = [{x:0, y:0}];
             currentEntity.points.push({ x: parseFloat(value), y: 0 });
          }
          if (code === 21 && currentEntity.points && currentEntity.points[1]) currentEntity.points[1].y = parseFloat(value);
          break;
        case 'CIRCLE':
        case 'ARC':
          if (code === 10) currentEntity.center = { x: parseFloat(value), y: 0 };
          if (code === 20 && currentEntity.center) currentEntity.center.y = parseFloat(value);
          if (code === 40) currentEntity.radius = parseFloat(value);
          if (code === 50) currentEntity.startAngle = parseFloat(value);
          if (code === 51) currentEntity.endAngle = parseFloat(value);
          break;
        case 'LWPOLYLINE':
          if (code === 10) polylinePoints.push({ x: parseFloat(value), y: 0 });
          if (code === 20 && polylinePoints.length > 0) {
             polylinePoints[polylinePoints.length - 1].y = parseFloat(value);
          }
          if (code === 70) {
              const flag = parseInt(value, 10);
              if ((flag & 1) === 1) polylineClosed = true;
          }
          break;
      }
    }
  }

  if (currentEntity && currentType) {
     finalizeEntity(entities, currentType, currentEntity, polylinePoints, polylineClosed);
  }

  return calculateStatsFromEntities(entities);
};

function finalizeEntity(list: SimpleEntity[], type: string, data: any, polyPoints: any[], closed: boolean) {
  if (type === 'LWPOLYLINE') {
    data.points = [...polyPoints];
    // If closed flag is set, push start point to end to close loop for logic
    if (closed && data.points.length > 2) {
        const first = data.points[0];
        const last = data.points[data.points.length-1];
        if (first.x !== last.x || first.y !== last.y) {
            data.points.push({ ...first });
        }
    }
  }
  
  if (type === 'LINE' || type === 'CIRCLE' || type === 'ARC' || type === 'LWPOLYLINE') {
     list.push({ type: type as EntityType, ...data });
  }
}