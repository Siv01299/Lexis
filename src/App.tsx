import React, { useState, useRef, useEffect } from 'react';
import { 
  Search, 
  Upload, 
  TrendingUp, 
  Shield, 
  Zap, 
  Info, 
  AlertCircle,
  ChevronRight,
  BarChart3,
  History,
  Target,
  ExternalLink,
  Loader2,
  Image as ImageIcon,
  Star,
  MessageSquare,
  CheckCircle2,
  Calendar,
  Clock,
  User
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';
import { analyzeMatch, getUpcomingMatches, getTeamStats, askAI } from './services/geminiService';
import { CornerAnalysis, AnalysisStatus, MatchListItem } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("animate-pulse bg-zinc-800/50 rounded-xl", className)} />
);

export default function App() {
  const [input, setInput] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [status, setStatus] = useState<AnalysisStatus>('idle');
  const [result, setResult] = useState<CornerAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [upcomingMatches, setUpcomingMatches] = useState<MatchListItem[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [quickStats, setQuickStats] = useState<{
    home?: { name: string; avgCorners: number; recentForm: string; keyStats: string[] };
    away?: { name: string; avgCorners: number; recentForm: string; keyStats: string[] };
  } | null>(null);
  const [isFetchingStats, setIsFetchingStats] = useState(false);
  const [activeTab, setActiveTab] = useState<'analysis' | 'ask'>('analysis');
  const [askInput, setAskInput] = useState('');
  const [askResult, setAskResult] = useState<{ answer: string; sources: { title: string; uri: string }[] } | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchMatches = async () => {
      try {
        const matches = await getUpcomingMatches();
        setUpcomingMatches(matches);
      } catch (err) {
        console.error('Failed to fetch upcoming matches', err);
      } finally {
        setLoadingMatches(false);
      }
    };
    fetchMatches();
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyze = async (isFast: boolean = false) => {
    if (!input && !image) {
      setError('Please provide team names or an image of the fixture.');
      return;
    }

    setStatus('analyzing');
    setError(null);
    setFeedbackSubmitted(false);
    setFeedbackRating(0);
    setFeedbackComment('');
    
    try {
      const data = await analyzeMatch(input || 'Analyze this fixture', image || undefined, isFast);
      setResult(data);
      setStatus('success');
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err) {
      console.error(err);
      setError('Failed to analyze match. Please try again.');
      setStatus('error');
    }
  };

  const handleMatchClick = async (match: MatchListItem) => {
    const matchStr = `${match.homeTeam} vs ${match.awayTeam}`;
    setInput(matchStr);
    
    setStatus('analyzing');
    setError(null);
    setFeedbackSubmitted(false);
    setFeedbackRating(0);
    setFeedbackComment('');
    
    try {
      const data = await analyzeMatch(matchStr);
      setResult(data);
      setStatus('success');
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err) {
      console.error(err);
      setError('Failed to analyze match. Please try again.');
      setStatus('error');
    }
  };

  const handleFetchQuickStats = async () => {
    if (!input) return;
    setIsFetchingStats(true);
    setQuickStats(null);
    try {
      const teams = input.split(/vs|v|-/i).map(t => t.trim());
      if (teams.length >= 2) {
        const [home, away] = await Promise.all([
          getTeamStats(teams[0]),
          getTeamStats(teams[1])
        ]);
        setQuickStats({ home, away });
      } else {
        const stats = await getTeamStats(teams[0]);
        setQuickStats({ home: stats });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsFetchingStats(false);
    }
  };

  const submitFeedback = async () => {
    if (!result) return;
    try {
      await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchName: `${result.teamA.name} vs ${result.teamB.name}`,
          rating: feedbackRating,
          comment: feedbackComment,
          predictionRange: result.prediction?.expectedRange || 'N/A'
        })
      });
      setFeedbackSubmitted(true);
    } catch (err) {
      console.error('Failed to submit feedback', err);
    }
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askInput.trim()) return;
    setIsAsking(true);
    setAskResult(null);
    try {
      const res = await askAI(askInput);
      setAskResult(res);
    } catch (err) {
      console.error(err);
      setAskResult({ answer: "Sorry, I couldn't get an answer for that.", sources: [] });
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-zinc-100 font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="border-b border-white/5 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-black" />
            </div>
            <span className="font-bold text-xl tracking-tight">CornerPro <span className="text-emerald-500">AI</span></span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <button 
              onClick={() => setActiveTab('analysis')}
              className={`transition-colors ${activeTab === 'analysis' ? 'text-emerald-500 font-bold' : 'hover:text-white'}`}
            >
              Analysis
            </button>
            <button 
              onClick={() => setActiveTab('ask')}
              className={`transition-colors ${activeTab === 'ask' ? 'text-emerald-500 font-bold' : 'hover:text-white'}`}
            >
              Ask AI
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 md:py-12">
        {activeTab === 'analysis' ? (
          <>
            {/* Popular Matches Section */}
        <section className="mb-12">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Zap className="w-6 h-6 text-emerald-500" />
                Popular Upcoming Matches
              </h2>
              <p className="text-zinc-400 text-sm">Select a match for instant corner analysis</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {loadingMatches ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-zinc-900/50 border border-white/5 rounded-2xl p-5 h-[160px]">
                  <Skeleton className="w-24 h-4 mb-4" />
                  <Skeleton className="w-full h-6 mb-2" />
                  <Skeleton className="w-full h-6 mb-4" />
                  <Skeleton className="w-32 h-4" />
                </div>
              ))
            ) : upcomingMatches.length > 0 ? (
              upcomingMatches.map((match) => (
                <motion.button
                  key={match.id}
                  whileHover={{ scale: 1.02, y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleMatchClick(match)}
                  className="bg-zinc-900/50 hover:bg-zinc-800/50 border border-white/5 hover:border-emerald-500/30 rounded-2xl p-5 text-left transition-all group relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ChevronRight className="w-5 h-5 text-emerald-500" />
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded">
                      {match.competition}
                    </span>
                    {match.status === 'LIVE' && (
                      <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-red-500 bg-red-500/10 px-2 py-0.5 rounded animate-pulse">
                        <span className="w-1 h-1 bg-red-500 rounded-full" />
                        Live
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 mb-4">
                    <div className="flex justify-between items-end">
                      <h3 className="font-bold text-lg leading-tight group-hover:text-emerald-400 transition-colors">
                        {match.homeTeam}
                      </h3>
                      {match.homeStats && (
                        <span className="text-[10px] text-zinc-500 font-mono bg-white/5 px-1.5 py-0.5 rounded">{match.homeStats}</span>
                      )}
                    </div>
                    <div className="flex justify-between items-end">
                      <h3 className="font-bold text-lg leading-tight group-hover:text-emerald-400 transition-colors">
                        {match.awayTeam}
                      </h3>
                      {match.awayStats && (
                        <span className="text-[10px] text-zinc-500 font-mono bg-white/5 px-1.5 py-0.5 rounded">{match.awayStats}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium">
                    <Calendar className="w-3 h-3" />
                    {match.date}
                  </div>
                </motion.button>
              ))
            ) : (
              <div className="col-span-full py-12 text-center bg-zinc-900/30 rounded-2xl border border-dashed border-white/10">
                <p className="text-zinc-500">No popular matches found at the moment.</p>
              </div>
            )}
          </div>
        </section>

        <div className="grid lg:grid-cols-[400px_1fr] gap-8 items-start">
          
          {/* Input Section */}
          <section className="space-y-6">
            <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">Match Details</h2>
                <p className="text-sm text-zinc-400">Enter team names or upload a screenshot of the fixture.</p>
              </div>

              <div className="space-y-4">
                <div className="relative">
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="e.g. Arsenal vs Manchester City"
                    className="w-full bg-black border border-white/10 rounded-xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all min-h-[120px] resize-none"
                  />
                  <div className="absolute right-4 bottom-4 flex gap-2">
                    <button
                      onClick={handleFetchQuickStats}
                      disabled={!input || isFetchingStats}
                      className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-emerald-500 disabled:opacity-50 transition-all"
                      title="Fetch Quick Web Stats"
                    >
                      {isFetchingStats ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {quickStats && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4 space-y-4"
                  >
                    <div className="flex items-center gap-2 text-emerald-500 text-xs font-bold uppercase tracking-wider">
                      <Zap className="w-3 h-3" />
                      Quick Web Stats
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {quickStats.home && (
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-zinc-300 truncate">{quickStats.home.name}</p>
                          <p className="text-[10px] text-emerald-500 font-mono">{quickStats.home.avgCorners} corners/avg</p>
                          <p className="text-[10px] text-zinc-500 italic truncate">{quickStats.home.recentForm}</p>
                        </div>
                      )}
                      {quickStats.away && (
                        <div className="space-y-1 text-right">
                          <p className="text-xs font-bold text-zinc-300 truncate">{quickStats.away.name}</p>
                          <p className="text-[10px] text-emerald-500 font-mono">{quickStats.away.avgCorners} corners/avg</p>
                          <p className="text-[10px] text-zinc-500 italic truncate">{quickStats.away.recentForm}</p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "border-2 border-dashed border-white/10 rounded-xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-all",
                    image && "border-emerald-500/50 bg-emerald-500/5"
                  )}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleImageUpload} 
                    className="hidden" 
                    accept="image/*"
                  />
                  {image ? (
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden">
                      <img src={image} alt="Preview" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                        <Upload className="w-6 h-6" />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center">
                        <ImageIcon className="w-6 h-6 text-zinc-400" />
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-medium">Upload Fixture Image</p>
                        <p className="text-xs text-zinc-500 mt-1">PNG, JPG up to 10MB</p>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex gap-4">
                  <button
                    onClick={() => handleAnalyze(true)}
                    disabled={status === 'analyzing'}
                    className="flex-1 bg-zinc-800 hover:bg-zinc-700 disabled:bg-zinc-800 text-white font-bold py-4 rounded-xl transition-all flex items-center justify-center gap-2 group border border-white/10"
                  >
                    {status === 'analyzing' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <Zap className="w-5 h-5 text-emerald-500" />
                        Fast Analysis
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => handleAnalyze(false)}
                    disabled={status === 'analyzing'}
                    className="flex-[2] bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-700 text-black font-bold py-4 rounded-xl transition-all flex items-center justify-center gap-2 group"
                  >
                    {status === 'analyzing' ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Analyzing Data...
                      </>
                    ) : (
                      <>
                        Generate Deep Analysis
                        <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-red-400 text-sm bg-red-400/10 p-3 rounded-lg border border-red-400/20">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {error}
                  </div>
                )}
              </div>
            </div>

            {/* Confidence Scoring Explanation */}
            <div className="bg-zinc-900/50 border border-white/5 rounded-2xl p-6">
              <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-4 flex items-center gap-2">
                <Target className="w-4 h-4" />
                Scoring System
              </h3>
              <div className="space-y-3 text-xs text-zinc-400 leading-relaxed">
                <p><strong className="text-emerald-500">1-3: Low Confidence.</strong> Limited data, conflicting styles, or unpredictable H2H history.</p>
                <p><strong className="text-emerald-500">4-7: Medium Confidence.</strong> Solid historical trends and clear tactical patterns from at least one team.</p>
                <p><strong className="text-emerald-500">8-10: High Confidence.</strong> Strong alignment between manager tactics, wide-play stats, and consistent H2H trends.</p>
              </div>
            </div>
          </section>

          {/* Results Section */}
          <section className="min-h-[600px]">
            <AnimatePresence mode="wait">
              {status === 'idle' && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="h-full flex flex-col items-center justify-center text-center p-12 border border-white/5 rounded-3xl bg-zinc-900/20"
                >
                  <div className="w-20 h-20 bg-zinc-800 rounded-3xl flex items-center justify-center mb-6">
                    <BarChart3 className="w-10 h-10 text-zinc-500" />
                  </div>
                  <h3 className="text-2xl font-bold mb-2">Ready for Analysis</h3>
                  <p className="text-zinc-400 max-w-md">
                    Provide a match above to unlock AI-powered corner predictions, interactive visualizations, and tactical insights.
                  </p>
                </motion.div>
              )}

              {status === 'analyzing' && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-8"
                >
                  {/* Prediction Skeleton */}
                  <div className="bg-zinc-900 border border-white/5 rounded-3xl p-8 space-y-4">
                    <div className="flex items-center gap-2">
                      <Skeleton className="w-24 h-6" />
                      <Skeleton className="w-32 h-6" />
                    </div>
                    <Skeleton className="w-3/4 h-12" />
                    <Skeleton className="w-full h-6" />
                    <div className="flex gap-3">
                      <Skeleton className="w-32 h-10 rounded-full" />
                      <Skeleton className="w-32 h-10 rounded-full" />
                      <Skeleton className="w-32 h-10 rounded-full" />
                    </div>
                  </div>

                  {/* Charts Skeleton */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6 space-y-6">
                      <Skeleton className="w-48 h-5" />
                      <Skeleton className="w-full h-[240px]" />
                    </div>
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6 space-y-6">
                      <Skeleton className="w-48 h-5" />
                      <Skeleton className="w-full h-[240px]" />
                    </div>
                  </div>

                  {/* Details Skeleton */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6 space-y-4">
                      <Skeleton className="w-32 h-8" />
                      <Skeleton className="w-full h-20" />
                      <Skeleton className="w-full h-20" />
                    </div>
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6 space-y-4">
                      <Skeleton className="w-32 h-8" />
                      <Skeleton className="w-full h-20" />
                      <Skeleton className="w-full h-20" />
                    </div>
                  </div>
                </motion.div>
              )}

              {status === 'success' && result && (
                <motion.div 
                  ref={resultsRef}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-8"
                >
                  {/* Prediction Header */}
                  <div className="bg-emerald-500 rounded-3xl p-8 text-black relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-10">
                      <Target className="w-48 h-48" />
                    </div>
                    <div className="relative z-10">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-3 py-1 bg-black text-emerald-500 text-xs font-bold rounded-full uppercase tracking-wider">AI Prediction</span>
                          <div className={cn(
                            "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
                            result.matchStatus === 'LIVE' ? "bg-red-500 text-white animate-pulse" : 
                            result.matchStatus === 'UPCOMING' ? "bg-blue-500 text-white" : 
                            "bg-zinc-700 text-zinc-300"
                          )}>
                            {result.matchStatus}
                          </div>
                          <div className="flex items-center gap-1 px-3 py-1 bg-black/20 rounded-full text-xs font-bold">
                            <Star className="w-3 h-3 fill-current" />
                            Confidence: {result.prediction?.confidence || 0}/10
                          </div>
                        </div>
                      </div>
                      <div className="mb-4">
                        <div className="flex items-end gap-4 mb-1">
                          <h2 className="text-5xl md:text-7xl font-black">{result.prediction?.totalCorners || 0}</h2>
                          <div className="mb-2">
                            <p className="text-xs font-bold uppercase tracking-widest opacity-60">Total Predicted</p>
                            <p className="text-xl font-bold">{result.prediction?.expectedRange || 'N/A'} Range</p>
                          </div>
                        </div>
                        
                        {result.prediction?.safestOverLimit !== undefined && result.prediction?.safestUnderLimit !== undefined && (
                          <div className="flex gap-4 mt-6">
                            <div className="bg-black/20 px-4 py-3 rounded-xl border border-emerald-500/20">
                              <p className="text-[10px] uppercase font-bold text-emerald-500 mb-1">Safest Over</p>
                              <p className="text-2xl font-black text-white">Over {result.prediction.safestOverLimit}</p>
                            </div>
                            <div className="bg-black/20 px-4 py-3 rounded-xl border border-blue-500/20">
                              <p className="text-[10px] uppercase font-bold text-blue-500 mb-1">Safest Under</p>
                              <p className="text-2xl font-black text-white">Under {result.prediction.safestUnderLimit}</p>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-4 mt-6">
                          {typeof result.matchDate === 'string' && (
                            <>
                              <p className="text-sm font-bold opacity-70 flex items-center gap-2 bg-black/5 px-3 py-1 rounded-lg">
                                <Calendar className="w-4 h-4" />
                                {result.matchDate.includes(' at ') ? result.matchDate.split(' at ')[0] : result.matchDate}
                              </p>
                              {result.matchDate.includes(' at ') && (
                                <p className="text-sm font-bold opacity-70 flex items-center gap-2 bg-black/5 px-3 py-1 rounded-lg">
                                  <Clock className="w-4 h-4" />
                                  {result.matchDate.split(' at ')[1]}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      <p className="text-sm font-medium mb-6 opacity-80 max-w-2xl">{result.prediction?.confidenceExplanation || 'No explanation provided.'}</p>
                      <div className="flex flex-wrap gap-3">
                        {(result.prediction?.reasoning || []).map((reason, i) => (
                          <div key={i} className="bg-black/10 backdrop-blur-md px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2">
                            <Zap className="w-4 h-4" />
                            {reason}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Data Visualization Section */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6">
                      <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-6 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4" />
                        Corner Trends (Last 5 Matches)
                      </h3>
                      <div className="h-[240px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={(result?.teamA?.historicalTrend || []).map((t, i) => ({
                            name: `M${i+1}`,
                            [result?.teamA?.name || 'Team A']: t.corners,
                            [result?.teamB?.name || 'Team B']: (result?.teamB?.historicalTrend || [])[i]?.corners || 0
                          }))}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
                            <XAxis dataKey="name" stroke="#666" fontSize={12} />
                            <YAxis stroke="#666" fontSize={12} />
                            <Tooltip 
                              contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: '8px' }}
                              itemStyle={{ fontSize: '12px' }}
                            />
                            <Line type="monotone" dataKey={result?.teamA?.name || 'Team A'} stroke="#10b981" strokeWidth={3} dot={{ fill: '#10b981' }} />
                            <Line type="monotone" dataKey={result?.teamB?.name || 'Team B'} stroke="#3b82f6" strokeWidth={3} dot={{ fill: '#3b82f6' }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="flex justify-center gap-6 mt-4">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-emerald-500" />
                          <span className="text-xs text-zinc-400">{result?.teamA?.name || 'Team A'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-blue-500" />
                          <span className="text-xs text-zinc-400">{result?.teamB?.name || 'Team B'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6">
                      <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-6 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4" />
                        Predicted vs Historical Average
                      </h3>
                      <div className="h-[240px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={[
                            { 
                              name: result?.teamA?.name || 'Team A', 
                              Predicted: result?.teamA?.predictedCorners || 0, 
                              Average: result?.teamA?.historicalAverage || 0 
                            },
                            { 
                              name: result?.teamB?.name || 'Team B', 
                              Predicted: result?.teamB?.predictedCorners || 0, 
                              Average: result?.teamB?.historicalAverage || 0 
                            }
                          ]}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
                            <XAxis dataKey="name" stroke="#666" fontSize={12} />
                            <YAxis stroke="#666" fontSize={12} />
                            <Tooltip 
                              cursor={{fill: 'rgba(255,255,255,0.05)'}}
                              contentStyle={{ backgroundColor: '#18181b', border: '1px solid #3f3f46', borderRadius: '8px' }}
                              itemStyle={{ fontSize: '12px' }}
                            />
                            <Bar dataKey="Predicted" fill="#10b981" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="Average" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="flex justify-center gap-6 mt-4">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-emerald-500" />
                          <span className="text-xs text-zinc-400">Predicted</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full bg-blue-500" />
                          <span className="text-xs text-zinc-400">Hist. Average</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Detailed Analysis Grid */}
                  <div className="grid md:grid-cols-2 gap-6">
                    {/* Team A */}
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold text-emerald-500">{result?.teamA?.name || 'Team A'}</h3>
                        <Shield className="w-5 h-5 text-zinc-500" />
                      </div>
                      <div className="space-y-4">
                        <div>
                          <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Style of Play</label>
                          <p className="text-sm mt-1 leading-relaxed">{result?.teamA?.styleOfPlay || 'N/A'}</p>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                            <User className="w-3 h-3" />
                            Manager Tactical Setup
                          </label>
                          <p className="text-sm mt-1 leading-relaxed text-zinc-300">{result?.teamA?.managerTactics || 'N/A'}</p>
                        </div>
                        <div className="bg-black/40 p-4 rounded-xl border border-white/5 flex justify-between items-center">
                          <div>
                            <label className="text-xs font-bold text-emerald-500 uppercase tracking-widest">Corner Stats</label>
                            <p className="text-sm mt-1 font-medium">{result?.teamA?.cornerStats || 'N/A'}</p>
                          </div>
                          <div className="text-right">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Predicted</label>
                            <p className="text-2xl font-black text-emerald-500">{result?.teamA?.predictedCorners || 0}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Team B */}
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold text-emerald-500">{result?.teamB?.name || 'Team B'}</h3>
                        <Shield className="w-5 h-5 text-zinc-500" />
                      </div>
                      <div className="space-y-4">
                        <div>
                          <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Style of Play</label>
                          <p className="text-sm mt-1 leading-relaxed">{result?.teamB?.styleOfPlay || 'N/A'}</p>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                            <User className="w-3 h-3" />
                            Manager Tactical Setup
                          </label>
                          <p className="text-sm mt-1 leading-relaxed text-zinc-300">{result?.teamB?.managerTactics || 'N/A'}</p>
                        </div>
                        <div className="bg-black/40 p-4 rounded-xl border border-white/5 flex justify-between items-center">
                          <div>
                            <label className="text-xs font-bold text-emerald-500 uppercase tracking-widest">Corner Stats</label>
                            <p className="text-sm mt-1 font-medium">{result?.teamB?.cornerStats || 'N/A'}</p>
                          </div>
                          <div className="text-right">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Predicted</label>
                            <p className="text-2xl font-black text-blue-500">{result?.teamB?.predictedCorners || 0}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tactical Comparison */}
                  {result.tacticalComparison && (
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-8 space-y-6">
                      <h3 className="text-lg font-bold flex items-center gap-2 mb-4">
                        <Target className="w-5 h-5 text-emerald-500" />
                        Tactical Comparison & Corner Influence
                      </h3>
                      
                      <div className="grid md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4">
                            <h4 className="text-sm font-bold text-emerald-500 mb-2 flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4" />
                              Similarities
                            </h4>
                            <ul className="space-y-2">
                              {result.tacticalComparison.similarities.map((sim, i) => (
                                <li key={i} className="text-sm text-zinc-300 flex items-start gap-2">
                                  <span className="text-emerald-500 mt-0.5">•</span>
                                  <span>{sim}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        
                        <div className="space-y-4">
                          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4">
                            <h4 className="text-sm font-bold text-blue-500 mb-2 flex items-center gap-2">
                              <AlertCircle className="w-4 h-4" />
                              Differences
                            </h4>
                            <ul className="space-y-2">
                              {result.tacticalComparison.differences.map((diff, i) => (
                                <li key={i} className="text-sm text-zinc-300 flex items-start gap-2">
                                  <span className="text-blue-500 mt-0.5">•</span>
                                  <span>{diff}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                      
                      <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-white/5">
                        <div>
                          <h4 className="text-sm font-bold text-zinc-400 mb-2 uppercase tracking-widest">Game Flow Impact</h4>
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {result.tacticalComparison.gameFlowImpact}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-zinc-400 mb-2 uppercase tracking-widest">Corner Influence</h4>
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {result.tacticalComparison.cornerInfluence}
                          </p>
                        </div>
                      </div>

                      <div className="pt-6 border-t border-white/5">
                        <h4 className="text-sm font-bold text-emerald-500 mb-2 uppercase tracking-widest flex items-center gap-2">
                          <Zap className="w-4 h-4" />
                          Tactical Synthesis
                        </h4>
                        <p className="text-sm text-zinc-300 leading-relaxed italic">
                          {result.tacticalComparison.tacticalSynthesis}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* H2H & Overview */}
                  <div className="grid md:grid-cols-[1fr_300px] gap-6">
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-8 space-y-6">
                      {result.prediction?.deepAnalysis && (
                        <div>
                          <h3 className="text-lg font-bold flex items-center gap-2 mb-4">
                            <Zap className="w-5 h-5 text-emerald-500" />
                            Deep Analysis
                          </h3>
                          <div className="prose prose-invert max-w-none text-zinc-400 text-sm leading-relaxed">
                            <ReactMarkdown>{result.prediction.deepAnalysis}</ReactMarkdown>
                          </div>
                        </div>
                      )}
                      
                      <div className={result.prediction?.deepAnalysis ? "pt-6 border-t border-white/5" : ""}>
                        <h3 className="text-lg font-bold flex items-center gap-2 mb-4">
                          <History className="w-5 h-5 text-emerald-500" />
                          H2H & Historical Context
                        </h3>
                        <p className="text-zinc-400 leading-relaxed italic mb-6">"{result.h2hAnalysis}"</p>
                        
                        {result.h2hTrend && result.h2hTrend.length > 0 && (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                              <thead>
                                <tr className="border-b border-white/5 text-zinc-500">
                                  <th className="pb-3 font-bold uppercase tracking-wider text-[10px]">Date</th>
                                  <th className="pb-3 font-bold uppercase tracking-wider text-[10px]">Match</th>
                                  <th className="pb-3 font-bold uppercase tracking-wider text-[10px] text-center">Home C</th>
                                  <th className="pb-3 font-bold uppercase tracking-wider text-[10px] text-center">Away C</th>
                                  <th className="pb-3 font-bold uppercase tracking-wider text-[10px] text-center">Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5">
                                {result.h2hTrend.map((match, i) => (
                                  <tr key={i} className="hover:bg-white/5 transition-colors">
                                    <td className="py-3 text-zinc-500 text-[11px]">{match.date}</td>
                                    <td className="py-3">
                                      <div className="flex items-center gap-2">
                                        <span className={cn("font-medium", match.homeTeam === result?.teamA?.name ? "text-emerald-500" : "text-zinc-300")}>{match.homeTeam}</span>
                                        <span className="text-zinc-600 text-[10px]">vs</span>
                                        <span className={cn("font-medium", match.awayTeam === result?.teamB?.name ? "text-blue-500" : "text-zinc-300")}>{match.awayTeam}</span>
                                      </div>
                                    </td>
                                    <td className="py-3 text-center font-mono text-zinc-400">{match.homeCorners}</td>
                                    <td className="py-3 text-center font-mono text-zinc-400">{match.awayCorners}</td>
                                    <td className="py-3 text-center">
                                      <span className="bg-zinc-800 px-2 py-0.5 rounded text-amber-500 font-bold font-mono">
                                        {match.totalCorners}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                      <div className="pt-6 border-t border-white/5">
                        <h3 className="text-lg font-bold mb-4">Match Overview</h3>
                        <div className="prose prose-invert max-w-none text-zinc-400 text-sm leading-relaxed">
                          <ReactMarkdown>{result.matchOverview}</ReactMarkdown>
                        </div>
                      </div>
                    </div>

                    {/* Sources */}
                    <div className="bg-zinc-900 border border-white/5 rounded-2xl p-6">
                      <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-4">Data Sources</h3>
                      <div className="space-y-3">
                        {(result.sources || []).map((source, i) => (
                          <a 
                            key={i} 
                            href={source.uri} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="flex items-center justify-between p-3 bg-black/40 rounded-xl border border-white/5 hover:border-emerald-500/50 transition-all group"
                          >
                            <span className="text-xs font-medium truncate max-w-[180px]">{source.title}</span>
                            <ExternalLink className="w-3 h-3 text-zinc-500 group-hover:text-emerald-500 transition-colors" />
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* User Feedback Mechanism */}
                  <div className="bg-zinc-900/50 border border-white/5 rounded-3xl p-8">
                    <div className="max-w-2xl mx-auto text-center space-y-6">
                      <div className="space-y-2">
                        <h3 className="text-xl font-bold">How accurate was this analysis?</h3>
                        <p className="text-sm text-zinc-400">Your feedback helps us retrain our models for better accuracy.</p>
                      </div>

                      {feedbackSubmitted ? (
                        <motion.div 
                          initial={{ scale: 0.9, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-2xl flex flex-col items-center gap-3"
                        >
                          <CheckCircle2 className="w-12 h-12 text-emerald-500" />
                          <p className="font-bold text-emerald-500">Thank you for your feedback!</p>
                          <p className="text-sm text-zinc-400">We've stored your response to improve future predictions.</p>
                        </motion.div>
                      ) : (
                        <div className="space-y-6">
                          <div className="flex justify-center gap-4">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setFeedbackRating(star)}
                                className="transition-transform hover:scale-110 active:scale-95"
                              >
                                <Star 
                                  className={cn(
                                    "w-10 h-10 transition-colors",
                                    feedbackRating >= star ? "fill-emerald-500 text-emerald-500" : "text-zinc-700"
                                  )} 
                                />
                              </button>
                            ))}
                          </div>
                          
                          <div className="relative">
                            <textarea
                              value={feedbackComment}
                              onChange={(e) => setFeedbackComment(e.target.value)}
                              placeholder="Add a brief comment (optional)..."
                              className="w-full bg-black border border-white/10 rounded-xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all min-h-[80px] resize-none"
                            />
                            <MessageSquare className="absolute right-4 bottom-4 w-4 h-4 text-zinc-500" />
                          </div>

                          <button
                            onClick={submitFeedback}
                            disabled={feedbackRating === 0}
                            className="bg-zinc-100 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-600 text-black font-bold py-3 px-8 rounded-xl transition-all"
                          >
                            Submit Feedback
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
        </>
        ) : null}

        {activeTab === 'ask' && (
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-12">
              <div className="w-16 h-16 bg-emerald-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Zap className="w-8 h-8 text-emerald-500" />
              </div>
              <h1 className="text-4xl md:text-5xl font-black mb-4 tracking-tight">
                Ask <span className="text-emerald-500">CornerPro AI</span>
              </h1>
              <p className="text-zinc-400 text-lg max-w-xl mx-auto">
                Ask any football-related question. I'll search the web for the latest stats, news, and insights.
              </p>
            </div>

            <form onSubmit={handleAskSubmit} className="relative mb-12 group">
              <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500 to-blue-500 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200" />
              <div className="relative flex items-center bg-zinc-900 border border-white/10 rounded-2xl p-2 shadow-2xl">
                <input
                  type="text"
                  value={askInput}
                  onChange={(e) => setAskInput(e.target.value)}
                  placeholder="e.g., Who has the most corners in the Premier League this season?"
                  className="w-full bg-transparent text-white placeholder-zinc-500 px-4 py-3 outline-none text-lg"
                  disabled={isAsking}
                />
                <button
                  type="submit"
                  disabled={isAsking || !askInput.trim()}
                  className="bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black p-3 rounded-xl transition-all flex items-center justify-center min-w-[56px]"
                >
                  {isAsking ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <ChevronRight className="w-6 h-6" />
                  )}
                </button>
              </div>
            </form>

            <AnimatePresence mode="wait">
              {askResult && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="bg-zinc-900/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl"
                >
                  <div className="prose prose-invert prose-emerald max-w-none mb-8">
                    <div className="whitespace-pre-wrap text-zinc-300 leading-relaxed">
                      {askResult.answer}
                    </div>
                  </div>

                  {askResult.sources && askResult.sources.length > 0 && (
                    <div className="mt-8 pt-8 border-t border-white/10">
                      <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-4">Sources</h3>
                      <div className="flex flex-col gap-2">
                        {askResult.sources.map((source, i) => (
                          <a
                            key={i}
                            href={source.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between p-3 bg-black/40 rounded-xl border border-white/5 hover:border-emerald-500/50 transition-all group"
                          >
                            <span className="text-sm font-medium truncate max-w-[80%]">{source.title}</span>
                            <ExternalLink className="w-4 h-4 text-zinc-500 group-hover:text-emerald-500 transition-colors" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-12 mt-12 bg-black/50">
        <div className="max-w-7xl mx-auto px-4 text-center space-y-4">
          <div className="flex items-center justify-center gap-2 opacity-50">
            <TrendingUp className="w-4 h-4" />
            <span className="text-sm font-bold tracking-tight">CornerPro AI</span>
          </div>
          <p className="text-xs text-zinc-500 max-w-xl mx-auto leading-relaxed">
            Data provided for informational purposes only. Football outcomes are unpredictable. Always gamble responsibly. AI analysis is based on historical trends and real-time news grounding.
          </p>
        </div>
      </footer>
    </div>
  );
}
