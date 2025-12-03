import { GoogleGenAI } from "@google/genai";
import { CostBreakdown, GlobalConfig, DxfStats } from "../types";

export const analyzeCostWithGemini = async (
  config: GlobalConfig,
  breakdown: CostBreakdown,
  dxfStats: DxfStats | null
): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing. Please check your environment configuration.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const prompt = `
    You are an expert CNC Laser Cutting Manufacturing Engineer. 
    Analyze the following cost breakdown and job parameters for a laser cutting job.
    
    JOB STATISTICS:
    - Total Cut Length: ${dxfStats ? (dxfStats.totalCutLength / 1000).toFixed(2) + ' m' : 'N/A'}
    - Sheet Area Used (Bounding Box): ${dxfStats ? (dxfStats.boundingBoxArea / 1000000).toFixed(4) + ' m²' : 'N/A'}
    - Cutting Speed: ${config.cutting.cuttingSpeed} mm/min
    - Kerf Width: ${config.cutting.kerfWidth} mm
    
    COST INPUTS:
    - Machine Cost: NPR ${config.machine.capitalCost}
    - Electricity Rate: NPR ${config.power.electricityRate}/kWh
    - Gas: ${config.gas.type} at NPR ${config.gas.costPerUnit}/unit
    - Material Cost: NPR ${config.material.costPerSqm}/m²
    
    CALCULATED COSTS (NPR):
    - Total Job Cost: ${breakdown.totalJobCost.toFixed(2)}
    - Processing Cost (Machine+Labor+Power+Gas): ${breakdown.processingCost.toFixed(2)}
    - Material Cost: ${breakdown.materialTotalCost.toFixed(2)}
    - Hourly Run Rate: ${breakdown.totalHourlyRate.toFixed(2)} / hr
    
    Please provide a professional, concise summary (max 200 words) that includes:
    1. A formal quote summary text.
    2. One or two specific recommendations to reduce the cost (e.g., changing gas type, increasing speed if possible, or nesting efficiency).
    3. Format the response in Markdown.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "";
  } catch (error) {
    console.error("Gemini analysis failed:", error);
    return "Could not generate analysis at this time. Please try again.";
  }
};
