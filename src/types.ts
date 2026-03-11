export interface TeamStats {
  averageCorners: number;
  cornersConceded: number;
  recentForm: string[];
  h2hCorners: number;
}

export interface HistoricalData {
  match: string;
  corners: number;
  date: string;
}

export interface H2HMatch {
  date: string;
  homeTeam: string;
  awayTeam: string;
  homeCorners: number;
  awayCorners: number;
  totalCorners: number;
}

export interface MatchListItem {
  id: string;
  homeTeam: string;
  awayTeam: string;
  competition: string;
  date: string;
  status: 'LIVE' | 'UPCOMING';
  homeStats?: string;
  awayStats?: string;
}

export interface CornerAnalysis {
  matchOverview: string;
  matchStatus: 'LIVE' | 'UPCOMING' | 'PAST';
  matchDate: string;
  teamA: {
    name: string;
    styleOfPlay: string;
    managerTactics: string;
    cornerStats: string;
    historicalAverage: number;
    historicalTrend: HistoricalData[];
    predictedCorners: number;
  };
  teamB: {
    name: string;
    styleOfPlay: string;
    managerTactics: string;
    cornerStats: string;
    historicalAverage: number;
    historicalTrend: HistoricalData[];
    predictedCorners: number;
  };
  h2hAnalysis: string;
  h2hTrend: H2HMatch[];
  tacticalComparison?: {
    similarities: string[];
    differences: string[];
    cornerInfluence: string;
    gameFlowImpact: string;
    tacticalSynthesis: string;
  };
  prediction: {
    totalCorners: number;
    expectedRange: string;
    safestOverLimit: number;
    safestUnderLimit: number;
    confidence: number; // 1-10 scale
    confidenceExplanation: string;
    deepAnalysis: string;
    reasoning: string[];
  };
  sources: { title: string; uri: string }[];
}

export type AnalysisStatus = 'idle' | 'analyzing' | 'success' | 'error';
