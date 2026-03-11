import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { jsonrepair } from "jsonrepair";
import { CornerAnalysis, MatchListItem } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const CACHE_KEY_MATCHES = "lexis_ai_upcoming_matches";
const CACHE_EXPIRY = 1000 * 60 * 60; // 1 hour

async function retryWithBackoff<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const isRateLimit = error?.message?.includes("429") || error?.status === "RESOURCE_EXHAUSTED" || (typeof error === 'string' && error.includes("429"));
      
      if (isRateLimit && i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
        console.warn(`Rate limit hit (429). Retrying in ${Math.round(delay)}ms... (Attempt ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export async function getUpcomingMatches(): Promise<MatchListItem[]> {
  // 1. Check Cache
  try {
    const cached = localStorage.getItem(CACHE_KEY_MATCHES);
    if (cached) {
      const { data, timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_EXPIRY) {
        console.log("Returning cached upcoming matches...");
        return data;
      }
    }
  } catch (e) {
    console.warn("Failed to read from cache", e);
  }

  const model = "gemini-3-flash-preview";
  const currentDate = new Date().toISOString();

  const systemInstruction = `
    You are a football data provider. 
    Current Date: ${currentDate}.
    
    Task: Find 6-8 popular upcoming or live football matches from major leagues (Premier League, La Liga, Champions League, etc.).
    Be extremely concise. Do not include unnecessary details.
    CRITICAL: Ensure all JSON output is perfectly valid. Do NOT use unescaped quotes inside strings. Avoid using quotes inside text fields entirely.
    LIMIT ALL STRING FIELDS TO A MAXIMUM OF 1 SENTENCE.
    
    Return the matches in a structured JSON format:
    {
      "matches": [
        {
          "id": "string (unique)",
          "homeTeam": "string",
          "awayTeam": "string",
          "competition": "string",
          "date": "string (e.g. Today, 20:00)",
          "status": "LIVE" | "UPCOMING",
          "homeStats": "string (e.g. '6.2 corners/avg')",
          "awayStats": "string (e.g. '5.8 corners/avg')"
        }
      ]
    }
    
    Use Google Search to find real, current, and popular fixtures.
  `;

  try {
    const response = await retryWithBackoff(async () => {
      return await ai.models.generateContent({
        model,
        contents: "Find popular upcoming football matches.",
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 4096,
          tools: [{ googleSearch: {} }]
        }
      });
    });

    const text = response.text || "{}";
    const cleanedText = text.replace(/^```json\n?/, "").replace(/\n?```$/, "").trim();
    let data;
    try {
      data = JSON.parse(cleanedText);
    } catch (e) {
      console.warn("Failed to parse JSON directly in getUpcomingMatches, attempting repair...");
      try {
        const repairedText = jsonrepair(cleanedText);
        data = JSON.parse(repairedText);
      } catch (repairError) {
        console.error("Failed to parse JSON even after repair. Raw text:", cleanedText);
        throw repairError;
      }
    }
    
    const matches = data.matches || [];
    
    // 2. Update Cache
    if (matches.length > 0) {
      localStorage.setItem(CACHE_KEY_MATCHES, JSON.stringify({
        data: matches,
        timestamp: Date.now()
      }));
    }
    
    return matches;
  } catch (error: any) {
    console.error("Error fetching upcoming matches:", error);
    
    // 3. Fallback to stale cache on error
    try {
      const cached = localStorage.getItem(CACHE_KEY_MATCHES);
      if (cached) {
        const { data } = JSON.parse(cached);
        console.log("Returning stale cached matches due to error...");
        return data;
      }
    } catch (e) {}
    
    return [];
  }
}

const CACHE_KEY_ANALYSIS = "lexis_ai_analysis_cache";
const CACHE_KEY_STATS = "lexis_ai_stats_cache";
const CACHE_KEY_ASK = "lexis_ai_ask_cache";

function getCache<T>(key: string): Record<string, { data: T, timestamp: number }> {
  try {
    const cached = localStorage.getItem(key);
    return cached ? JSON.parse(cached) : {};
  } catch (e) {
    return {};
  }
}

function setCache<T>(key: string, subKey: string, data: T) {
  try {
    const cache = getCache<T>(key);
    cache[subKey] = { data, timestamp: Date.now() };
    localStorage.setItem(key, JSON.stringify(cache));
  } catch (e) {}
}

export async function getTeamStats(teamName: string): Promise<{
  name: string;
  avgCorners: number;
  recentForm: string;
  keyStats: string[];
}> {
  // Check Cache
  const cache = getCache<any>(CACHE_KEY_STATS);
  if (cache[teamName] && Date.now() - cache[teamName].timestamp < CACHE_EXPIRY) {
    console.log("Returning cached team stats...");
    return cache[teamName].data;
  }

  const systemInstruction = `You are a football statistics expert. Use Google Search to find the latest corner-related stats for the given team. CRITICAL: Ensure all JSON output is perfectly valid. Do NOT use unescaped quotes inside strings. Avoid using quotes inside text fields entirely. LIMIT ALL STRING FIELDS TO A MAXIMUM OF 3 SENTENCES.`;
  const prompt = `Find the most recent corner kick statistics for ${teamName}. Include their average corners per match this season, their recent form (last 5 games), and 2-3 key tactical stats related to corner creation. Return the data in a structured JSON format.`;
  
  try {
    const response = await retryWithBackoff(async () => {
      return await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 2048,
          tools: [{ googleSearch: {} }],
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              avgCorners: { type: Type.NUMBER },
              recentForm: { type: Type.STRING },
              keyStats: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["name", "avgCorners", "recentForm", "keyStats"]
          }
        }
      });
    });

    const text = response.text || "{}";
    const cleanedText = text.replace(/^```json\n?/, "").replace(/\n?```$/, "").trim();
    let data;
    try {
      data = JSON.parse(cleanedText);
    } catch (e) {
      console.warn("Failed to parse JSON directly in getTeamStats, attempting repair...");
      try {
        const repairedText = jsonrepair(cleanedText);
        data = JSON.parse(repairedText);
      } catch (repairError) {
        console.error("Failed to parse JSON even after repair. Raw text:", cleanedText);
        throw repairError;
      }
    }
    
    setCache(CACHE_KEY_STATS, teamName, data);
    return data;
  } catch (error) {
    console.error("Error fetching team stats:", error);
    if (cache[teamName]) return cache[teamName].data;
    throw error;
  }
}

export async function analyzeMatch(
  input: string,
  image?: string,
  isFast?: boolean
): Promise<CornerAnalysis> {
  const cacheKey = `${input}_${image ? 'img' : 'noimg'}_${isFast ? 'fast' : 'deep'}`;
  const cache = getCache<CornerAnalysis>(CACHE_KEY_ANALYSIS);
  
  if (cache[cacheKey] && Date.now() - cache[cacheKey].timestamp < CACHE_EXPIRY) {
    console.log("Returning cached analysis...");
    return cache[cacheKey].data;
  }

  const model = isFast ? "gemini-3.1-flash-lite-preview" : "gemini-3-flash-preview";
  const currentDate = new Date().toISOString();
  
  const systemInstruction = `
    You are an expert football (soccer) analyst specializing in corner kick predictions.
    Current Date and Time: ${currentDate}.
    
    Your task is to provide a deep, data-driven analysis of a match's corner potential.
    Do not just copy data from sources. You MUST use different sources to analyze the data given and produce results based on deep analysis.
    Give a clear reason for the selected prediction.
    Indicate the safest over and under limit of corners to bet on to aim at profits.
    
    CRITICAL RULES:
    1. Only provide detailed stats and predictions for LIVE matches or matches that are YET TO OCCUR (UPCOMING).
    2. If the match is in the PAST, you must still identify it as PAST, but focus the analysis on what happened and why, while indicating it is no longer a valid prediction target.
    3. You MUST determine the match status: "LIVE", "UPCOMING", or "PAST" based on the current time provided.
    4. You MUST provide the match date and kickoff time in a human-readable format.
    5. Round ALL numbers to a maximum of 2 decimal places. NEVER output numbers with more than 2 decimal places.
    6. EXTREMELY IMPORTANT: Limit ALL string fields (like styleOfPlay, deepAnalysis, etc.) to a MAXIMUM of 3 sentences. Manager tactics can be slightly longer (up to 5 sentences) to elaborate on corner generation/concession. NEVER generate long walls of text.
    
    Analyze the following:
    1. Team stats: Average corners for/against.
    2. Manager style: Specifically how the manager sets up the team to generate corners (e.g., overlapping fullbacks, high volume of crosses, winning deflections) or concede them (e.g., narrow defensive block, allowing crosses but clearing them).
    3. H2H history: Previous corner counts in this fixture.
    4. Match Context: Importance of the game, injuries to key wing-backs or wingers.
    5. Tactical Comparison: Provide a detailed tactical comparison between Team A and Team B, focusing on how their playing styles and manager tactics influence corner counts. Include similarities, differences, and a specific explanation of the corner influence.

    CONCISENESS IS KEY: Keep descriptions under 200 characters (except for managerTactics, tacticalComparison.cornerInfluence and deepAnalysis which can be up to 600 characters). Do not dump large amounts of text.
    CRITICAL: Ensure all JSON output is perfectly valid. Do NOT use unescaped quotes inside strings. Avoid using quotes inside text fields entirely.
    CRITICAL: NEVER output a string longer than 1000 characters for ANY field.
    
    Return the analysis in a structured JSON format matching this schema:
    {
      "matchOverview": "string",
      "matchStatus": "LIVE" | "UPCOMING" | "PAST",
      "matchDate": "string (Format: [Day of week], [Month] [Day], [Year] at [Time] [Timezone], e.g., Wednesday, March 11, 2026 at 8:00 PM UTC)",
      "teamA": { 
        "name": "string", 
        "styleOfPlay": "string", 
        "managerTactics": "string", 
        "cornerStats": "string",
        "historicalAverage": number (average corners per match over the last 10-20 games),
        "historicalTrend": [{ "match": "string", "corners": number, "date": "string" }],
        "predictedCorners": number
      },
      "teamB": { 
        "name": "string", 
        "styleOfPlay": "string", 
        "managerTactics": "string", 
        "cornerStats": "string",
        "historicalAverage": number (average corners per match over the last 10-20 games),
        "historicalTrend": [{ "match": "string", "corners": number, "date": "string" }],
        "predictedCorners": number
      },
      "h2hAnalysis": "string",
      "h2hTrend": [{ 
        "date": "string", 
        "homeTeam": "string", 
        "awayTeam": "string", 
        "homeCorners": number, 
        "awayCorners": number, 
        "totalCorners": number 
      }],
      "tacticalComparison": {
        "similarities": ["string"],
        "differences": ["string"],
        "cornerInfluence": "string explaining how the tactical differences and similarities influence the corner count",
        "gameFlowImpact": "string explaining how the tactical matchup will affect the overall game flow, pace, and territory",
        "tacticalSynthesis": "A comprehensive summary explaining how the interplay between the listed similarities and differences specifically dictates the final corner prediction."
      },
      "prediction": { 
        "totalCorners": number,
        "expectedRange": "string", 
        "safestOverLimit": number,
        "safestUnderLimit": number,
        "confidence": number (1-10), 
        "confidenceExplanation": "string explaining how the score was derived from data strength, H2H, and tactics",
        "deepAnalysis": "string detailing the deep analysis from multiple sources",
        "reasoning": ["string"] 
      }
    }
    
    Always use Google Search grounding to get the most recent stats and news.
  `;

  const parts: any[] = [{ text: input }];
  
  if (image) {
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: image.split(',')[1]
      }
    });
  }

  try {
    const response = await retryWithBackoff(async () => {
      return await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 8192,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchOverview: { type: Type.STRING },
              matchStatus: { type: Type.STRING, description: "LIVE | UPCOMING | PAST" },
              matchDate: { type: Type.STRING },
              teamA: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  styleOfPlay: { type: Type.STRING },
                  managerTactics: { type: Type.STRING },
                  cornerStats: { type: Type.STRING },
                  historicalTrend: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        match: { type: Type.STRING },
                        corners: { type: Type.NUMBER },
                        date: { type: Type.STRING }
                      }
                    }
                  },
                  predictedCorners: { type: Type.NUMBER }
                }
              },
              teamB: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  styleOfPlay: { type: Type.STRING },
                  managerTactics: { type: Type.STRING },
                  cornerStats: { type: Type.STRING },
                  historicalTrend: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        match: { type: Type.STRING },
                        corners: { type: Type.NUMBER },
                        date: { type: Type.STRING }
                      }
                    }
                  },
                  predictedCorners: { type: Type.NUMBER }
                }
              },
              h2hAnalysis: { type: Type.STRING },
              h2hTrend: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    match: { type: Type.STRING },
                    corners: { type: Type.NUMBER },
                    date: { type: Type.STRING }
                  }
                }
              },
              tacticalComparison: {
                type: Type.OBJECT,
                properties: {
                  similarities: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  },
                  differences: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  },
                  cornerInfluence: { type: Type.STRING }
                }
              },
              prediction: {
                type: Type.OBJECT,
                properties: {
                  totalCorners: { type: Type.NUMBER },
                  expectedRange: { type: Type.STRING },
                  safestOverLimit: { type: Type.NUMBER },
                  safestUnderLimit: { type: Type.NUMBER },
                  confidence: { type: Type.NUMBER },
                  confidenceExplanation: { type: Type.STRING },
                  deepAnalysis: { type: Type.STRING },
                  reasoning: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  }
                }
              }
            }
          },
          tools: isFast ? undefined : [{ googleSearch: {} }]
        }
      });
    });

    const text = response.text || "{}";
    // Clean potential markdown wrapping and fix overly long numbers
    const cleanedText = text.replace(/^```json\n?/, "").replace(/\n?```$/, "").trim().replace(/(\d+\.\d{2})\d+/g, "$1");
    let analysis;
    try {
      analysis = JSON.parse(cleanedText);
    } catch (e) {
      console.warn("Failed to parse JSON directly, attempting repair...");
      try {
        const repairedText = jsonrepair(cleanedText);
        analysis = JSON.parse(repairedText);
      } catch (repairError) {
        console.error("Failed to parse JSON even after repair. Raw text:", cleanedText);
        throw repairError;
      }
    }
    
    // Extract grounding sources
    const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map(chunk => ({
      title: chunk.web?.title || "Source",
      uri: chunk.web?.uri || ""
    })).filter(s => s.uri) || [];

    const result = { ...analysis, sources };
    setCache(CACHE_KEY_ANALYSIS, cacheKey, result);
    return result;
  } catch (error) {
    console.error("Error analyzing match:", error);
    // Fallback to stale cache
    if (cache[cacheKey]) return cache[cacheKey].data;
    throw new Error("Failed to analyze match data. Please check your input and try again.");
  }
}

export async function askAI(query: string): Promise<{ answer: string; sources: { title: string; uri: string }[] }> {
  const cache = getCache<{ answer: string; sources: { title: string; uri: string }[] }>(CACHE_KEY_ASK);
  if (cache[query] && Date.now() - cache[query].timestamp < CACHE_EXPIRY) {
    console.log("Returning cached AI answer...");
    return cache[query].data;
  }

  try {
    const response = await retryWithBackoff(async () => {
      return await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: query,
        config: {
          systemInstruction: "You are a football expert. Answer the user's question about football using Google Search for the most up-to-date information. Provide a concise and accurate answer.",
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        }
      });
    });

    const answer = response.text || "I couldn't find an answer to that.";
    const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map(chunk => ({
      title: chunk.web?.title || "Source",
      uri: chunk.web?.uri || ""
    })).filter(s => s.uri) || [];

    const result = { answer, sources };
    setCache(CACHE_KEY_ASK, query, result);
    return result;
  } catch (error) {
    console.error("Error asking AI:", error);
    if (cache[query]) return cache[query].data;
    throw new Error("Failed to get an answer. Please try again.");
  }
}
