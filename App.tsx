
import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate, Navigate, Outlet } from 'react-router-dom';
import { getAchievements, getActiveEvents, getAllMembers, getAnnouncementSettings, getArchivedContests, getEvents, updateMemberData, getUpcomingContests, isAdminLoggedIn, isSupabaseConfigured, syncLocalFromSupabase } from './services/db';
import { Achievement, ClubEvent, Member, WeeklyContest, CFContest, CFStandingsRow, UpcomingContest } from './types';
import { fetchMultipleCFUserInfo, fetchContestList, fetchContestStandings, fetchMultipleCFSolveStats, fetchVJudgeContestStandings, fetchCFRatingHistory } from './services/cfApi';
import MemberCard from './components/MemberCard';
import ContestBoard from './components/ContestBoard';
import RegistrationForm from './components/RegistrationForm';
import CreateContestForm from './components/CreateContestForm';
import Committee from './components/Committee';
import Logo from './components/Logo';
import AdminLogin from './components/AdminLogin';
import AdminPanel from './components/AdminPanel';

const PerformanceCharts = lazy(() => import('./components/PerformanceCharts'));
const DATA_UPDATED_EVENT = 'jstu:data-updated';

const Dashboard: React.FC = () => {
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cfContests, setCfContests] = useState<CFContest[]>([]);
  const [clubUpcoming, setClubUpcoming] = useState<UpcomingContest[]>([]);
  const [announcement, setAnnouncement] = useState<{ enabled: boolean; message: string }>({ enabled: false, message: '' });
  const [recentCFPerformance, setRecentCFPerformance] = useState<{contest: CFContest, results: CFStandingsRow[]} | null>(null);
  const CF_CONTEST_CACHE_KEY = 'cf_contest_cache_v1';
  const CF_CONTEST_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  const CLUB_STORAGE_PREFIX = 'jstu_';
  const liveMemberOverridesRef = useRef(
    new Map<string, Pick<Member, 'rating' | 'maxRating' | 'rank' | 'avatar' | 'totalSolved' | 'solvedThisWeek'>>()
  );

  const dedupeMembersByHandle = (members: Member[]): Member[] => {
    const byHandle = new Map<string, Member>();
    for (const member of members) {
      const key = member.cfHandle.trim().toLowerCase();
      if (!key) continue;
      const prev = byHandle.get(key);
      if (!prev) {
        byHandle.set(key, member);
        continue;
      }
      byHandle.set(key, {
        ...prev,
        rating: Math.max(prev.rating || 0, member.rating || 0),
        maxRating: Math.max(prev.maxRating || 0, member.maxRating || 0),
        totalSolved: Math.max(prev.totalSolved || 0, member.totalSolved || 0),
        solvedThisWeek: Math.max(prev.solvedThisWeek || 0, member.solvedThisWeek || 0),
        rank: member.rank || prev.rank,
        avatar: member.avatar || prev.avatar
      });
    }
    return [...byHandle.values()];
  };

  const loadContestCache = (): CFContest[] => {
    try {
      const raw = localStorage.getItem(CF_CONTEST_CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as { ts: number; contests: CFContest[] };
      if (!parsed?.ts || !Array.isArray(parsed.contests)) return [];
      if (Date.now() - parsed.ts > CF_CONTEST_CACHE_TTL_MS) return [];
      return parsed.contests;
    } catch {
      return [];
    }
  };

  const saveContestCache = (contests: CFContest[]) => {
    try {
      localStorage.setItem(CF_CONTEST_CACHE_KEY, JSON.stringify({ ts: Date.now(), contests }));
    } catch {
      // Ignore storage errors (private mode, quota, etc.)
    }
  };

  const refreshLocalSnapshot = () => {
    const members = dedupeMembersByHandle(getAllMembers()).map((member) => {
      const override = liveMemberOverridesRef.current.get(member.cfHandle.trim().toLowerCase());
      return override ? { ...member, ...override } : member;
    });
    const upcoming = getUpcomingContests();
    const announcementSettings = getAnnouncementSettings();
    setAllMembers(members);
    setClubUpcoming(upcoming.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()));
    setAnnouncement(announcementSettings);
    return members;
  };

  const loadAndSyncMembers = async () => {
    const initialData = refreshLocalSnapshot();

    setIsSyncing(true);
    try {
      const [liveStats, solveStats, contests] = await Promise.all([
        fetchMultipleCFUserInfo(initialData.map(m => m.cfHandle)),
        fetchMultipleCFSolveStats(initialData.map(m => m.cfHandle)),
        fetchContestList()
      ]);

      if (liveStats.length > 0 || solveStats.length > 0) {
        const liveByHandle = new Map(liveStats.map((ls) => [ls.handle.toLowerCase(), ls]));
        const solvedByHandle = new Map(solveStats.map((ss) => [ss.handle.toLowerCase(), ss]));

        const synced = initialData.map((m) => {
          const key = m.cfHandle.toLowerCase();
          const live = liveByHandle.get(key);
          const solved = solvedByHandle.get(key);

          return {
            ...m,
            rating: live?.rating ?? m.rating,
            maxRating: live?.maxRating ?? m.maxRating,
            rank: live?.rank ?? m.rank,
            avatar: live?.titlePhoto ?? m.avatar,
            totalSolved: solved?.totalSolved ?? m.totalSolved,
            solvedThisWeek: solved?.solvedLast7Days ?? m.solvedThisWeek
          };
        });

        for (const member of synced) {
          liveMemberOverridesRef.current.set(member.cfHandle.trim().toLowerCase(), {
            rating: member.rating,
            maxRating: member.maxRating,
            rank: member.rank,
            avatar: member.avatar,
            totalSolved: member.totalSolved,
            solvedThisWeek: member.solvedThisWeek
          });
        }

        for (let i = 0; i < initialData.length; i += 1) {
          const prev = initialData[i];
          const next = synced[i];
          if (
            prev.rating !== next.rating ||
            prev.maxRating !== next.maxRating ||
            prev.rank !== next.rank ||
            prev.avatar !== next.avatar ||
            prev.totalSolved !== next.totalSolved ||
            prev.solvedThisWeek !== next.solvedThisWeek
          ) {
            updateMemberData(prev.id, next);
          }
        }

        setAllMembers(dedupeMembersByHandle(synced));
      }

      if (contests.length > 0) {
        saveContestCache(contests);
      }

      const nowSeconds = Math.floor(Date.now() / 1000);
      const contestSource = contests.length > 0 ? contests : loadContestCache();

      if (contestSource.length > 0) {
        // Filter upcoming or currently running CF contests - Show exactly 2
        let upcomingCF = contestSource
          .filter(c => c.phase === 'BEFORE' || c.phase === 'CODING')
          .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds);

        // Fallback: if phases are missing/incorrect, use future start times.
        if (upcomingCF.length === 0) {
          upcomingCF = contestSource
            .filter(c => c.startTimeSeconds > nowSeconds)
            .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds);
        }

        setCfContests(upcomingCF.slice(0, 2));

        // Fetch internal club ranking for the most recent finished contest
        const finished = contestSource.filter(c => c.phase === 'FINISHED').sort((a, b) => b.startTimeSeconds - a.startTimeSeconds);
        if (finished.length > 0) {
          const lastContest = finished[0];
          const handles = initialData.map(m => m.cfHandle).filter(h => h);
          if (handles.length > 0) {
            const results = await fetchContestStandings(lastContest.id, handles);
            if (results.length > 0) {
              setRecentCFPerformance({ contest: lastContest, results: results.sort((a, b) => a.rank - b.rank) });
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to sync dashboard data.', error);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    loadAndSyncMembers();
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void loadAndSyncMembers();
    }, 60000);

    const onFocus = () => {
      void loadAndSyncMembers();
    };

    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    const refresh = () => {
      refreshLocalSnapshot();
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith(CLUB_STORAGE_PREFIX)) {
        refresh();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const formatTime = (seconds: number) => {
    return new Date(seconds * 1000).toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-16 animate-in fade-in duration-500">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl md:rounded-[2.5rem] bg-[#0f172a] border border-slate-800 p-5 sm:p-8 md:p-16 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 blur-[120px] -mr-48 -mt-48"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-500/10 blur-[120px] -ml-48 -mb-48"></div>
        
        <div className="flex flex-col md:flex-row items-center gap-12 relative z-10">
          <div className="flex-1 text-center md:text-left">
            <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[10px] font-black uppercase tracking-widest mb-8">
              JSTU Programming Club{isSyncing ? ' - Syncing Live Stats' : ''}
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-7xl font-black text-white mb-6 md:mb-8 leading-[1.1] tracking-tight">
              Let's build <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-blue-500">problem solving skill</span>
            </h1>
            <p className="text-base md:text-lg text-slate-400 mb-8 md:mb-10 leading-relaxed max-w-xl">
              The premier hub for competitive programmers at JSTU. Track your VJudge growth, compare Codeforces stats, and conquer the leaderboards.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4 justify-center md:justify-start">
              <Link to="/register" className="w-full sm:w-auto text-center bg-emerald-600 hover:bg-emerald-500 text-white px-7 sm:px-10 py-4 sm:py-5 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-widest transition-all shadow-xl shadow-emerald-900/40">
                Join Club
              </Link>
              <Link to="/schedule" className="w-full sm:w-auto text-center bg-slate-800 hover:bg-slate-700 text-white px-7 sm:px-10 py-4 sm:py-5 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-widest border border-slate-700 transition-all">
                Propose Contest
              </Link>
            </div>
          </div>
          <div className="hidden lg:block">
             <div className="bg-white p-10 rounded-[4rem] shadow-2xl transform rotate-6 hover:rotate-0 transition-all duration-700">
                <Logo className="w-48 h-48" />
             </div>
          </div>
        </div>
      </section>

      {announcement.enabled && announcement.message.trim() && (
        <section className="bg-slate-900/60 border border-emerald-500/20 rounded-2xl overflow-hidden">
          <div className="flex items-center gap-4 px-4 py-3 border-b border-slate-800/80">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
              Announcement
            </span>
          </div>
          <div className="announcement-track">
            <div className="announcement-content">
              <span>{announcement.message}</span>
              <span aria-hidden="true">{announcement.message}</span>
            </div>
          </div>
        </section>
      )}

      {/* Contest Pulse */}
      <section>
        <div className="flex items-center justify-between mb-6 md:mb-8 px-2 gap-3">
          <h2 className="text-2xl font-black text-white flex items-center tracking-tight">
            <span className="w-2 h-8 bg-emerald-500 rounded-full mr-4"></span>
            Contest Pulse
          </h2>
          <div className="hidden sm:flex items-center space-x-2">
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></span>
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Live Tracking</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Club Battles */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-5 sm:p-6 md:p-8">
            <h3 className="text-lg font-bold text-white flex items-center mb-8">
              <svg className="w-5 h-5 mr-2 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              Club Battles (VJudge)
            </h3>
            
            {clubUpcoming.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-800 rounded-2xl">
                <p className="text-slate-500 text-sm font-medium">No active club contests</p>
              </div>
            ) : (
              <div className="space-y-4">
                {clubUpcoming.slice(0, 3).map(contest => (
                  <div key={contest.id} className="bg-slate-950 border border-slate-800 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 group hover:border-blue-500 transition-all">
                    <div className="flex-1 min-w-0 sm:mr-4">
                      <h4 className="text-white font-bold truncate mb-1">{contest.title}</h4>
                      <div className="flex items-center text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                        <svg className="w-3 h-3 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        {new Date(contest.startTime).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <a href={contest.vjudgeLink} target="_blank" rel="noreferrer" className="w-full sm:w-auto text-center bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all">
                      Join
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Codeforces Reminders */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-5 sm:p-6 md:p-8">
            <h3 className="text-lg font-bold text-white flex items-center mb-8">
              <svg className="w-5 h-5 mr-2 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              Next 2 Rounds (Codeforces)
            </h3>

            {cfContests.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-800 rounded-2xl">
                <p className="text-slate-500 text-sm font-medium">No upcoming CF rounds</p>
              </div>
            ) : (
              <div className="space-y-4">
                {cfContests.map(contest => (
                  <div key={contest.id} className="bg-slate-950 border border-slate-800 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:border-red-500 transition-all">
                    <div className="flex-1 min-w-0 sm:mr-4">
                      <div className="flex items-center space-x-2 mb-1">
                        {contest.phase === 'CODING' && <span className="px-2 py-0.5 bg-red-600 text-white text-[8px] font-black uppercase rounded-md animate-pulse">Running</span>}
                        <h4 className="text-white font-bold truncate">{contest.name}</h4>
                      </div>
                      <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{formatTime(contest.startTimeSeconds)}</div>
                    </div>
                    <a href={`https://codeforces.com/contest/${contest.id}`} target="_blank" rel="noreferrer" className="w-full sm:w-auto text-center bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider border border-slate-700 transition-all">
                      Link
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Internal Club Ranking for Codeforces */}
      {recentCFPerformance && (
        <section className="bg-slate-900/30 border border-slate-800 rounded-[2.5rem] p-8 md:p-12 overflow-hidden relative">
          <div className="absolute top-0 right-0 w-64 h-64 bg-red-500/5 blur-[80px] -mr-32 -mt-32"></div>
          <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8 gap-3">
              <div>
                <h2 className="text-2xl font-black text-white">Last Codeforces Battle</h2>
                <p className="text-slate-500 text-sm mt-1">{recentCFPerformance.contest.name}</p>
              </div>
              <div className="bg-red-500/10 border border-red-500/20 text-red-500 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                Club Leaderboard
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[520px]">
                <thead>
                  <tr className="text-slate-500 text-[10px] font-black uppercase tracking-widest border-b border-slate-800">
                    <th className="pb-4">Club Rank</th>
                    <th className="pb-4">Handle</th>
                    <th className="pb-4">Solved</th>
                    <th className="pb-4">Global Rank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {recentCFPerformance.results.slice(0, 5).map((res, idx) => (
                    <tr key={idx} className="hover:bg-white/5 transition-colors">
                      <td className="py-4 font-black text-white">{idx + 1}</td>
                      <td className="py-4 font-mono text-emerald-400">{res.handle}</td>
                      <td className="py-4 text-slate-300 font-bold">{res.solved}</td>
                      <td className="py-4 text-slate-500">#{res.rank}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Analytics */}
      <Suspense
        fallback={
          <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-slate-400 text-sm font-medium">
            Loading analytics...
          </section>
        }
      >
        <PerformanceCharts members={allMembers} />
      </Suspense>
      
    </div>
  );
};

const RankingsLayout = () => {
  const location = useLocation();
  const isTabActive = (path: string) => location.pathname === path;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl sm:text-3xl font-black text-white">Rankings</h1>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Link to="/rankings/codeforces" className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all ${isTabActive('/rankings/codeforces') ? 'bg-blue-600/20 border-blue-500/50 text-blue-200' : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'}`}>Codeforces</Link>
        <Link to="/rankings/vjudge" className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all ${isTabActive('/rankings/vjudge') ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-200' : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'}`}>VJudge Contest Rank</Link>
        <Link to="/rankings/achievements" className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all ${isTabActive('/rankings/achievements') ? 'bg-amber-600/20 border-amber-500/50 text-amber-200' : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'}`}>Club Achievements</Link>
      </div>
      <Outlet />
    </div>
  );
};

const CodeforcesRankingsPage = () => {
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    const refresh = () => {
      setMembers(getAllMembers());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('jstu_')) {
        refresh();
      }
    };

    refresh();
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const cfRankings = [...members].sort((a, b) => (b.rating - a.rating) || (b.maxRating - a.maxRating));

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-black text-white flex items-center tracking-tight">
        <span className="w-2 h-8 bg-blue-500 rounded-full mr-4"></span>
        Codeforces Rank
      </h2>
      {cfRankings.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-10 text-center text-slate-500 text-sm font-medium">
          No member stats yet
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[560px]">
              <thead className="bg-slate-950/50 text-slate-500 text-xs font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Club Rank</th>
                  <th className="px-6 py-4">Handle</th>
                  <th className="px-6 py-4">Current Rating</th>
                  <th className="px-6 py-4">Max Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {cfRankings.map((member, idx) => (
                  <tr key={member.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-4 font-black text-white">{idx + 1}</td>
                    <td className="px-6 py-4 font-mono text-emerald-400">{member.cfHandle}</td>
                    <td className="px-6 py-4 text-slate-300 font-bold">{member.rating}</td>
                    <td className="px-6 py-4 text-slate-400">{member.maxRating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

const VJudgeRankingsPage = () => {
  const [archivedBoards, setArchivedBoards] = useState<WeeklyContest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const getPerformance = (rank: number): string => {
      if (rank === 1) return 'Champion';
      if (rank <= 3) return 'Podium';
      if (rank <= 10) return 'Top 10';
      return 'Participant';
    };

    const refresh = async () => {
      setLoading(true);
      try {
        const archived = getArchivedContests();
        if (archived.length === 0) {
          if (mounted) setArchivedBoards([]);
          return;
        }

        const memberHandles = getAllMembers()
          .map((m) => m.vjudgeHandle.trim())
          .filter(Boolean);
        const uniqueHandles = [...new Set(memberHandles.map((h) => h.toLowerCase()))];

        const boards = await Promise.all(
          archived.map(async (contest): Promise<WeeklyContest> => {
            const standings = await fetchVJudgeContestStandings(contest.vjudgeLink, uniqueHandles);
            return {
              id: contest.id,
              title: contest.title,
              date: new Date(contest.startTime).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              }),
              platform: 'VJudge',
              contestLink: contest.vjudgeLink,
              results: standings.map((row) => ({
                rank: row.rank,
                handle: row.handle,
                solved: row.solved,
                penalty: row.penalty,
                performance: getPerformance(row.rank)
              }))
            };
          })
        );

        if (mounted) setArchivedBoards(boards);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void refresh();

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('jstu_')) {
        void refresh();
      }
    };

    const intervalId = window.setInterval(() => {
      void refresh();
    }, 60000);

    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-black text-white flex items-center tracking-tight">
        <span className="w-2 h-8 bg-emerald-500 rounded-full mr-4"></span>
        VJudge Contest Rank
      </h2>
      {loading ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-10 text-center text-slate-500 text-sm font-medium">
          Loading archived contests...
        </div>
      ) : archivedBoards.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-10 text-center text-slate-500 text-sm font-medium">
          No archived contests yet
        </div>
      ) : (
        archivedBoards.map((contest) => <ContestBoard key={contest.id} contest={contest} />)
      )}
    </section>
  );
};

const AchievementsRankingsPage = () => {
  const [achievements, setAchievements] = useState<Achievement[]>([]);

  useEffect(() => {
    const refresh = () => {
      setAchievements(getAchievements());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('jstu_')) {
        refresh();
      }
    };

    refresh();
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const contestPriority: Record<Achievement['platform'], number> = {
    ICPC: 0,
    NCPC: 1,
    IUPC: 2
  };

  const parseRankNumber = (position: string): number => {
    const normalized = String(position || '').toLowerCase().trim();
    const firstNumber = normalized.match(/\d+/);
    if (firstNumber) return Number(firstNumber[0]);
    if (normalized.includes('champion') || normalized.includes('winner')) return 1;
    if (normalized.includes('runner-up')) return 2;
    return Number.MAX_SAFE_INTEGER;
  };

  const getTopPercentLabel = (achievement: Achievement): string => {
    if (achievement.topPercent !== undefined && Number.isFinite(achievement.topPercent)) {
      return `${achievement.topPercent}%`;
    }
    const rankNumber = parseRankNumber(achievement.position);
    if (
      achievement.totalParticipants !== undefined &&
      Number.isFinite(achievement.totalParticipants) &&
      achievement.totalParticipants > 0 &&
      rankNumber !== Number.MAX_SAFE_INTEGER
    ) {
      return `${((rankNumber / achievement.totalParticipants) * 100).toFixed(2)}%`;
    }
    const percentFromPosition = String(achievement.position || '').match(/(\d+(?:\.\d+)?)\s*%/);
    return percentFromPosition ? `${percentFromPosition[1]}%` : '-';
  };

  const splitMembers = (members: string): string[] =>
    String(members || '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

  const teamNameClasses = [
    'text-cyan-300',
    'text-fuchsia-300',
    'text-emerald-300',
    'text-amber-300',
    'text-sky-300',
    'text-rose-300'
  ];

  const memberBadgeClasses = [
    'text-cyan-300',
    'text-fuchsia-300',
    'text-emerald-300',
    'text-amber-300',
    'text-blue-300',
    'text-rose-300'
  ];

  const sortedAchievements = [...achievements].sort((a, b) => {
    const priorityDiff = contestPriority[a.platform] - contestPriority[b.platform];
    if (priorityDiff !== 0) return priorityDiff;

    const rankDiff = parseRankNumber(a.position) - parseRankNumber(b.position);
    if (rankDiff !== 0) return rankDiff;

    if (b.year !== a.year) return b.year - a.year;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-black text-white flex items-center tracking-tight">
        <span className="w-2 h-8 bg-amber-500 rounded-full mr-4"></span>
        Club Achievements
      </h2>
      {sortedAchievements.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-10 text-center text-slate-500 text-sm font-medium">
          No achievements published yet
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[760px] md:min-w-[900px]">
              <thead className="bg-slate-950/50 text-slate-500 text-[10px] font-black uppercase tracking-widest border-b border-slate-800">
                <tr>
                  <th className="px-6 py-4">Team Name</th>
                  <th className="px-6 py-4">Team Members</th>
                  <th className="px-6 py-4">Contest</th>
                  <th className="px-6 py-4">Team Rank #</th>
                  <th className="px-6 py-4">Participants</th>
                  <th className="px-6 py-4">Top %</th>
                  <th className="px-6 py-4">Year</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {sortedAchievements.map((achievement, rowIdx) => {
                  const rankNumber = parseRankNumber(achievement.position);
                  const members = splitMembers(achievement.members);
                  return (
                    <tr key={achievement.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className={`px-6 py-4 font-black text-lg ${teamNameClasses[rowIdx % teamNameClasses.length]}`}>
                        {achievement.teamName}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {members.length === 0 ? (
                          <span className="text-slate-500">-</span>
                        ) : (
                          <div className="flex flex-col gap-2">
                            {members.map((member, idx) => (
                              <div
                                key={`${achievement.id}-member-${idx}`}
                                className={`text-sm font-semibold leading-5 ${memberBadgeClasses[idx % memberBadgeClasses.length]}`}
                              >
                                {member}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-slate-300 text-sm">
                        <div className="flex items-center gap-2">
                          <span>{achievement.contest}</span>
                          <span className="inline-flex px-2.5 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-300 text-[10px] font-black uppercase tracking-widest">
                            {achievement.platform}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-blue-300 font-black text-sm">
                        {Number.isFinite(rankNumber) && rankNumber !== Number.MAX_SAFE_INTEGER ? rankNumber : '-'}
                      </td>
                      <td className="px-6 py-4 text-slate-300 font-black text-sm">{achievement.totalParticipants ?? '-'}</td>
                      <td className="px-6 py-4 text-amber-300 font-black text-sm">{getTopPercentLabel(achievement)}</td>
                      <td className="px-6 py-4 text-slate-400 font-bold">{achievement.year}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

const EventsPage = () => {
  const [events, setEvents] = useState<ClubEvent[]>([]);

  useEffect(() => {
    const refresh = () => {
      setEvents(getEvents());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('jstu_')) {
        refresh();
      }
    };

    refresh();
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const activeEvents = events.filter((event) => event.isActive);
  const archiveEvents = events.filter((event) => !event.isActive);

  return (
    <div className="space-y-10 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-black text-white">Events</h1>
        {activeEvents.length > 0 && (
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            Active Event Live
          </span>
        )}
      </div>

      <section className={`${activeEvents.length > 0 ? 'ring-1 ring-emerald-500/20 rounded-3xl p-1 animate-pulse' : ''}`}>
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8">
          <h2 className="text-lg font-black text-white mb-4">Active Events</h2>
          {activeEvents.length === 0 ? (
            <div className="text-slate-500 text-sm">No active events right now.</div>
          ) : (
            <div className="space-y-4">
              {activeEvents.map((event) => (
                <article key={event.id} className="bg-slate-950 border border-emerald-500/20 rounded-2xl p-5">
                  <h3 className="text-white font-bold mb-2">{event.title}</h3>
                  <p className="text-slate-300 text-sm whitespace-pre-wrap leading-relaxed">{event.content}</p>
                  <a
                    href={event.contestLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block mt-4 text-emerald-300 hover:text-emerald-200 font-bold text-xs uppercase tracking-wider"
                  >
                    Open Contest Link
                  </a>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8">
        <h2 className="text-lg font-black text-white mb-4">Archived Events</h2>
        {archiveEvents.length === 0 ? (
          <div className="text-slate-500 text-sm">No archived events yet.</div>
        ) : (
          <div className="space-y-4">
            {archiveEvents.map((event) => (
              <article key={event.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-white font-bold mb-2">{event.title}</h3>
                <p className="text-slate-300 text-sm whitespace-pre-wrap leading-relaxed">{event.content}</p>
                <a
                  href={event.contestLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block mt-4 text-blue-300 hover:text-blue-200 font-bold text-xs uppercase tracking-wider"
                >
                  Open Contest Link
                </a>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const Header: React.FC = () => {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hasActiveEvents, setHasActiveEvents] = useState(false);
  const isActive = (path: string) =>
    path === '/rankings' ? location.pathname.startsWith('/rankings') : location.pathname === path;

  useEffect(() => {
    const refresh = () => {
      setHasActiveEvents(getActiveEvents().length > 0);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('jstu_')) {
        refresh();
      }
    };

    refresh();
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#0f172a]/80 border-b border-slate-800/50">
      <div className="container mx-auto px-4 sm:px-6 h-20 sm:h-24 flex items-center justify-between">
        <Link to="/" className="flex items-center space-x-4 group">
          <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center group-hover:scale-110 transition-all overflow-hidden shadow-xl p-1.5">
            <Logo className="w-full h-full" />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-white leading-none tracking-tight">JSTU<span className="text-emerald-500">.club</span></span>
            <span className="hidden sm:block text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Programming Club</span>
          </div>
        </Link>
        <nav className="hidden md:flex items-center space-x-2">
          <Link to="/" className={`px-5 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-white'}`}>Home</Link>
          <Link to="/rankings" className={`px-5 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/rankings') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Rankings</Link>
          <Link to="/members" className={`px-5 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/members') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Members</Link>
          <Link to="/events" className={`px-5 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all inline-flex items-center gap-2 ${isActive('/events') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'} ${hasActiveEvents ? 'animate-pulse' : ''}`}>
            Events
            {hasActiveEvents && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>}
          </Link>
          <Link to="/committee" className={`px-5 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/committee') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Board</Link>
        </nav>
        <button
          type="button"
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-700 text-slate-300"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen((v) => !v)}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={mobileOpen ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'} />
          </svg>
        </button>
      </div>
      {mobileOpen && (
        <nav className="md:hidden border-t border-slate-800/60 px-4 sm:px-6 py-3 flex flex-col gap-2 bg-[#0f172a]/95">
          <Link onClick={() => setMobileOpen(false)} to="/" className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Home</Link>
          <Link onClick={() => setMobileOpen(false)} to="/rankings" className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/rankings') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Rankings</Link>
          <Link onClick={() => setMobileOpen(false)} to="/members" className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/members') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Members</Link>
          <Link onClick={() => setMobileOpen(false)} to="/events" className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all inline-flex items-center gap-2 ${isActive('/events') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'} ${hasActiveEvents ? 'animate-pulse' : ''}`}>
            Events
            {hasActiveEvents && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>}
          </Link>
          <Link onClick={() => setMobileOpen(false)} to="/committee" className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${isActive('/committee') ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}>Board</Link>
        </nav>
      )}
    </header>
  );
};

const App: React.FC = () => {
  const [isBootstrapped, setIsBootstrapped] = useState(false);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        await syncLocalFromSupabase();
      } catch (error) {
        console.error('App bootstrap sync failed.', error);
      } finally {
        setIsBootstrapped(true);
      }
    };
    void bootstrap();
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    let syncing = false;
    const runSync = async () => {
      if (syncing) return;
      syncing = true;
      try {
        await syncLocalFromSupabase();
      } finally {
        syncing = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void runSync();
    }, 15000);

    const onFocus = () => {
      void runSync();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runSync();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (!isBootstrapped) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex items-center justify-center text-slate-400 text-sm font-semibold">
        Loading club data...
      </div>
    );
  }

  return (
    <Router>
      <div className="min-h-screen bg-[#0f172a] selection:bg-emerald-500/30 flex flex-col antialiased">
        <Header />
        <main className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-7xl flex-grow">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/rankings" element={<RankingsLayout />}>
              <Route index element={<Navigate to="/rankings/codeforces" replace />} />
              <Route path="codeforces" element={<CodeforcesRankingsPage />} />
              <Route path="vjudge" element={<VJudgeRankingsPage />} />
              <Route path="achievements" element={<AchievementsRankingsPage />} />
            </Route>
            <Route path="/members" element={<MembersPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/committee" element={<Committee />} />
            <Route path="/schedule" element={<SchedulePage />} />
            <Route path="/admin" element={<AdminRoute />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
        <footer className="border-t border-slate-800/50 py-16 text-center">
          <div className="flex flex-col items-center gap-4">
            <a
              href="https://www.facebook.com/ProgrammingClub.JSTU"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-700 bg-slate-900/60 text-slate-300 hover:text-white hover:border-blue-500/50 transition-all text-[11px] font-bold tracking-wide"
            >
              <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M22 12.07C22 6.48 17.52 2 11.93 2S2 6.48 2 12.07c0 4.99 3.66 9.13 8.44 9.88v-6.99H7.9v-2.89h2.54V9.86c0-2.5 1.49-3.88 3.77-3.88 1.09 0 2.23.2 2.23.2v2.46H15.2c-1.21 0-1.59.75-1.59 1.52v1.83h2.71l-.43 2.89h-2.28v6.99C18.34 21.2 22 17.06 22 12.07z" />
              </svg>
              Follow us on Facebook
            </a>
            <p className="text-slate-600 text-[10px] font-black uppercase tracking-[0.3em]">
              &copy; {new Date().getFullYear()} JSTU PROGRAMMING CLUB - JSTU
            </p>
          </div>
        </footer>
      </div>
    </Router>
  );
};

const AdminRoute = () => {
  const [authed, setAuthed] = useState(isAdminLoggedIn());
  if (!authed) return <AdminLogin onLogin={() => setAuthed(true)} />;
  return <AdminPanel />;
};

const MembersPage = () => {
  const [list, setList] = useState<Member[]>([]);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [ratingHistory, setRatingHistory] = useState<number[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const makeSparkline = (points: number[]): string => {
    const ticks = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];
    if (points.length === 0) return 'N/A';
    if (points.length === 1) return ticks[ticks.length - 1];

    const min = Math.min(...points);
    const max = Math.max(...points);
    if (max === min) {
      return points.map(() => ticks[3]).join('');
    }

    return points
      .map((point) => {
        const idx = Math.round(((point - min) / (max - min)) * (ticks.length - 1));
        return ticks[Math.max(0, Math.min(ticks.length - 1, idx))];
      })
      .join('');
  };

  const openMemberProgress = async (member: Member) => {
    setSelectedMember(member);
    setHistoryLoading(true);
    setRatingHistory([]);
    try {
      const history = await fetchCFRatingHistory(member.cfHandle);
      const trimmed = history.slice(-14);
      if (trimmed.length > 0) {
        setRatingHistory(trimmed);
      } else {
        // Fallback to a local mini-trend if CF history is unavailable.
        setRatingHistory([
          Math.max(0, member.rating - 120),
          Math.max(0, member.rating - 80),
          Math.max(0, member.rating - 40),
          member.rating
        ]);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    const refresh = () => {
      setList(getAllMembers());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith('jstu_')) {
        refresh();
      }
    };

    refresh();
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
    window.addEventListener('focus', refresh);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DATA_UPDATED_EVENT, refresh as EventListener);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return (
    <div className="animate-in fade-in duration-500">
      <h1 className="text-2xl sm:text-3xl font-black text-white mb-7 sm:mb-10">Member Directory</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8">
        {list.map((m) => <MemberCard key={m.id} member={m} onClick={openMemberProgress} />)}
      </div>

      {selectedMember && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white">{selectedMember.name}</h2>
                <p className="text-sm text-slate-400">@{selectedMember.cfHandle} • Current: {selectedMember.rating}</p>
              </div>
              <button
                type="button"
                className="text-slate-400 hover:text-white border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider"
                onClick={() => setSelectedMember(null)}
              >
                Close
              </button>
            </div>

            <div className="mt-6 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <p className="text-[11px] uppercase tracking-widest text-emerald-300 font-black mb-2">
                Rating Progress Sparkline
              </p>
              {historyLoading ? (
                <p className="text-slate-400 text-sm">Loading rating history...</p>
              ) : (
                <div className="space-y-2">
                  <p className="text-slate-100 text-xl font-mono tracking-wide leading-none">
                    📈 {makeSparkline(ratingHistory)}
                  </p>
                  <p className="text-xs text-slate-400">
                    {ratingHistory.length > 0
                      ? `From ${ratingHistory[0]} to ${ratingHistory[ratingHistory.length - 1]} (${ratingHistory.length} contests)`
                      : 'No rating history available yet.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const RegisterPage = () => {
  return (
    <div className="max-w-3xl mx-auto py-6 sm:py-12">
      <div className="bg-slate-900 border border-slate-800 p-5 sm:p-10 md:p-16 rounded-3xl md:rounded-[3rem] shadow-2xl">
        <h1 className="text-2xl sm:text-3xl font-black text-white mb-7 sm:mb-10 text-center">Join Club</h1>
        <RegistrationForm onSuccess={() => {}} />
      </div>
    </div>
  );
};

const SchedulePage = () => {
  const navigate = useNavigate();
  return (
    <div className="max-w-3xl mx-auto py-6 sm:py-12">
      <div className="bg-slate-900 border border-slate-800 p-5 sm:p-10 md:p-16 rounded-3xl md:rounded-[3rem] shadow-2xl">
        <h1 className="text-2xl sm:text-3xl font-black text-white mb-7 sm:mb-10 text-center">Contest Reminder</h1>
        <CreateContestForm onSuccess={() => navigate('/')} />
      </div>
    </div>
  );
};

export default App;
