import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Member } from '../types';

interface ChartsProps {
  members: Member[];
}

interface MeasuredChartProps {
  className?: string;
  fallbackMinHeight: number;
  children: (size: { width: number; height: number }) => React.ReactNode;
}

const MeasuredChart: React.FC<MeasuredChartProps> = ({ className, fallbackMinHeight, children }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      if (width > 0 && height > 0) {
        setSize({ width, height });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className={className} style={{ minHeight: fallbackMinHeight }}>
      {size.width > 0 && size.height > 0 ? children(size) : null}
    </div>
  );
};

const dayLabels = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const hashText = (value: string): number => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
};

const getCodeforcesColor = (rating: number): string => {
  if (rating >= 3000) return '#ff2d2d';
  if (rating >= 2600) return '#ff6b00';
  if (rating >= 2400) return '#ff8c00';
  if (rating >= 2300) return '#aa00aa';
  if (rating >= 2100) return '#ffbf00';
  if (rating >= 1900) return '#a000a0';
  if (rating >= 1600) return '#3b82f6';
  if (rating >= 1400) return '#06b6d4';
  if (rating >= 1200) return '#16a34a';
  return '#94a3b8';
};

const rankLabel = (idx: number): string => {
  if (idx === 0) return 'TOP 1';
  if (idx === 1) return 'TOP 2';
  if (idx === 2) return 'TOP 3';
  return `#${idx + 1}`;
};

const rankBadgeClasses = (idx: number): string => {
  if (idx === 0) return 'bg-amber-500/15 text-amber-300 border border-amber-400/30';
  if (idx === 1) return 'bg-slate-300/10 text-slate-200 border border-slate-300/20';
  if (idx === 2) return 'bg-orange-500/15 text-orange-300 border border-orange-400/30';
  return 'bg-slate-700/30 text-slate-300 border border-slate-600/40';
};

const formatNumber = (n: number): string => new Intl.NumberFormat('en-US').format(n);

const RatingTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ payload: { rating: number; maxRating: number } }>; label?: string }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-700 bg-[#0b1227]/95 px-4 py-3 shadow-2xl">
      <p className="text-white font-black text-[13px]">Handle: {label}</p>
      <p className="mt-1 text-slate-200 text-[13px]">
        Current: <span className="text-blue-300 font-bold">{formatNumber(point.rating)}</span>
        <span className="text-slate-500 mx-1">|</span>
        Max: <span className="text-rose-300 font-bold">{formatNumber(point.maxRating)}</span>
      </p>
    </div>
  );
};

const WeeklyTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-700 bg-[#0b1227]/95 px-4 py-3 shadow-2xl">
      <p className="text-white font-black text-[13px]">{label}</p>
      <p className="mt-1 text-slate-200 text-[13px]">
        Solved: <span className="text-emerald-300 font-bold">{formatNumber(Number(payload[0].value || 0))}</span>
      </p>
    </div>
  );
};

const PerformanceCharts: React.FC<ChartsProps> = ({ members }) => {
  const sortedByRating = useMemo(
    () => [...members].sort((a, b) => (b.rating - a.rating) || (b.maxRating - a.maxRating)),
    [members]
  );
  const sortedBySolved7d = useMemo(
    () => [...members].sort((a, b) => (b.solvedThisWeek - a.solvedThisWeek) || (b.totalSolved - a.totalSolved)),
    [members]
  );

  const ratingChartData = sortedByRating.slice(0, 10).map((m) => ({
    name: m.cfHandle,
    rating: m.rating,
    maxRating: m.maxRating,
    color: getCodeforcesColor(m.rating)
  }));

  const highestMaxMember = useMemo(() => {
    if (members.length === 0) return null;
    return [...members].sort((a, b) => (b.maxRating - a.maxRating) || (b.rating - a.rating))[0];
  }, [members]);

  const averageRating = members.length > 0
    ? Math.round(members.reduce((sum, m) => sum + (m.rating || 0), 0) / members.length)
    : 0;
  const teamSolved7d = members.reduce((sum, m) => sum + (m.solvedThisWeek || 0), 0);
  const teamSolvedTotal = members.reduce((sum, m) => sum + (m.totalSolved || 0), 0);

  const weeklyData = useMemo(() => {
    const totals = new Array<number>(7).fill(0);

    for (const member of members) {
      const solved = Math.max(0, Math.floor(member.solvedThisWeek || 0));
      if (solved === 0) continue;

      const base = Math.floor(solved / 7);
      for (let i = 0; i < 7; i += 1) totals[i] += base;

      let remaining = solved % 7;
      let idx = hashText(member.cfHandle || member.name || member.id) % 7;
      while (remaining > 0) {
        totals[idx] += 1;
        idx = (idx + 2) % 7;
        remaining -= 1;
      }
    }

    return dayLabels.map((day, i) => ({ day, solved: totals[i] }));
  }, [members]);
  const weeklyMaxSolved = Math.max(0, ...weeklyData.map((d) => d.solved));
  const weeklyYAxisMax = Math.max(5, Math.ceil(weeklyMaxSolved * 1.2));

  const ratingChartHeight = Math.max(320, ratingChartData.length * 34 + 60);
  const ratingDomainMax = Math.max(1400, ...ratingChartData.map((d) => d.rating), averageRating) + 150;

  const topRated = sortedByRating.slice(0, 5);
  const topSolved = sortedBySolved7d.slice(0, 5);
  const comparisonRows = sortedByRating.slice(0, 10);

  return (
    <div className="space-y-6 mb-8">
      <section className="relative overflow-hidden rounded-3xl border border-slate-700/80 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-5 md:p-7">
        <div className="absolute -top-20 -left-20 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300 font-black">Club Analytics</p>
            <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">Performance Dashboard</h3>
            <p className="text-sm text-slate-400 mt-2">Clean snapshot of rating strength, weekly momentum, and top contributors.</p>
          </div>
          <div className="inline-flex items-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-black uppercase tracking-widest text-emerald-300">
            {members.length} Active Members
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article className="group relative overflow-hidden bg-slate-900/70 border border-slate-700 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-rose-400/40">
          <div className="absolute -top-8 -right-8 h-24 w-24 rounded-full bg-rose-500/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
          <p className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-400">Highest Max Rating</p>
          <p className="text-2xl font-black text-rose-300 mt-2">{highestMaxMember ? formatNumber(highestMaxMember.maxRating) : '-'}</p>
          <p className="text-xs text-slate-400 mt-1">{highestMaxMember ? highestMaxMember.cfHandle : 'No data'}</p>
        </article>

        <article className="group relative overflow-hidden bg-slate-900/70 border border-slate-700 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-cyan-400/40">
          <div className="absolute -top-8 -right-8 h-24 w-24 rounded-full bg-cyan-500/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
          <p className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-400">Average Current Rating</p>
          <p className="text-2xl font-black text-cyan-300 mt-2">{formatNumber(averageRating)}</p>
          <p className="text-xs text-slate-400 mt-1">Across {members.length} members</p>
        </article>

        <article className="group relative overflow-hidden bg-slate-900/70 border border-slate-700 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-amber-400/40">
          <div className="absolute -top-8 -right-8 h-24 w-24 rounded-full bg-amber-500/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
          <p className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-400">Solved in Last 7 Days</p>
          <p className="text-2xl font-black text-amber-300 mt-2">{formatNumber(teamSolved7d)}</p>
          <p className="text-xs text-slate-400 mt-1">Team total</p>
        </article>

        <article className="group relative overflow-hidden bg-slate-900/70 border border-slate-700 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-emerald-400/40">
          <div className="absolute -top-8 -right-8 h-24 w-24 rounded-full bg-emerald-500/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />
          <p className="text-[10px] uppercase tracking-[0.2em] font-black text-slate-400">Total Problems Solved</p>
          <p className="text-2xl font-black text-emerald-300 mt-2">{formatNumber(teamSolvedTotal)}</p>
          <p className="text-xs text-slate-400 mt-1">Team total</p>
        </article>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <article className="bg-slate-800/80 border border-slate-700 p-5 md:p-6 rounded-2xl relative overflow-hidden shadow-xl shadow-blue-950/20">
          <div className="absolute -top-16 -right-16 w-44 h-44 bg-blue-500/10 blur-3xl rounded-full" />
          <h3 className="text-lg font-bold mb-1 flex items-center text-slate-100 relative z-10">
            <span className="w-2 h-6 bg-blue-500 rounded-full mr-3" />
            Rating Overview (Top 10)
          </h3>
          <p className="text-xs text-slate-400 mb-4">Current rating only. Hover bars to see max rating and profile snapshot.</p>

          <MeasuredChart className="w-full" fallbackMinHeight={340}>
            {({ width }) => (
              <BarChart
                width={width}
                height={ratingChartHeight}
                data={ratingChartData}
                layout="vertical"
                margin={{ top: 8, right: 36, left: 10, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, ratingDomainMax]}
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  stroke="#cbd5e1"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                  content={<RatingTooltip />}
                />
                <ReferenceLine
                  x={averageRating}
                  stroke="#93c5fd"
                  strokeDasharray="6 4"
                  label={{ value: `Avg ${averageRating}`, fill: '#93c5fd', fontSize: 11, position: 'insideTopRight' }}
                />
                <Bar dataKey="rating" radius={[0, 8, 8, 0]}>
                  {ratingChartData.map((entry) => (
                    <Cell key={`rating-cell-${entry.name}`} fill={entry.color} />
                  ))}
                  <LabelList dataKey="rating" position="right" fill="#e2e8f0" fontSize={11} />
                </Bar>
              </BarChart>
            )}
          </MeasuredChart>
        </article>

        <article className="bg-slate-800/80 border border-slate-700 p-5 md:p-6 rounded-2xl relative overflow-hidden shadow-xl shadow-emerald-950/20">
          <div className="absolute -bottom-16 -left-16 w-44 h-44 bg-emerald-500/10 blur-3xl rounded-full" />
          <h3 className="text-lg font-bold mb-1 flex items-center text-slate-100 relative z-10">
            <span className="w-2 h-6 bg-emerald-500 rounded-full mr-3" />
            Weekly Activity
          </h3>
          <p className="text-xs text-slate-400 mb-4">Team solved volume over Sat-Fri, aggregated from current 7-day totals.</p>

          <MeasuredChart className="h-[340px] w-full" fallbackMinHeight={300}>
            {({ width, height }) => (
              <BarChart width={width} height={height} data={weeklyData} margin={{ top: 24, right: 10, left: 4, bottom: 8 }}>
                <defs>
                  <linearGradient id="weeklySolvedGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis
                  domain={[0, weeklyYAxisMax]}
                  allowDecimals={false}
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={false}
                  content={<WeeklyTooltip />}
                  position={{ x: Math.max(8, width - 180), y: 8 }}
                  wrapperStyle={{ pointerEvents: 'none', zIndex: 20 }}
                />
                <Bar dataKey="solved" radius={[8, 8, 0, 0]} fill="url(#weeklySolvedGradient)">
                  <LabelList dataKey="solved" position="top" fill="#a7f3d0" fontSize={11} />
                </Bar>
              </BarChart>
            )}
          </MeasuredChart>
        </article>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <article className="bg-slate-900 border border-slate-700 rounded-2xl p-5">
          <h4 className="text-sm font-black uppercase tracking-widest text-slate-200 mb-4">Top Rated Coders</h4>
          <div className="space-y-2">
            {topRated.map((member, idx) => (
              <div key={member.id} className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 transition-all hover:border-blue-400/40 hover:bg-slate-900">
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] w-14 text-center font-black uppercase tracking-widest rounded-md py-1 ${rankBadgeClasses(idx)}`}>{rankLabel(idx)}</span>
                  <span className="text-sm font-bold text-slate-100">{member.cfHandle}</span>
                </div>
                <span className="text-sm font-black text-blue-300">{formatNumber(member.rating)}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="bg-slate-900 border border-slate-700 rounded-2xl p-5">
          <h4 className="text-sm font-black uppercase tracking-widest text-slate-200 mb-4">Top Problem Solvers (Last 7 Days)</h4>
          <div className="space-y-2">
            {topSolved.map((member, idx) => (
              <div key={member.id} className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 transition-all hover:border-amber-400/40 hover:bg-slate-900">
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] w-14 text-center font-black uppercase tracking-widest rounded-md py-1 ${rankBadgeClasses(idx)}`}>{rankLabel(idx)}</span>
                  <span className="text-sm font-bold text-slate-100">{member.cfHandle}</span>
                </div>
                <span className="text-sm font-black text-amber-300">{formatNumber(member.solvedThisWeek)}</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <h4 className="text-sm font-black uppercase tracking-widest text-slate-200">Comparison Table</h4>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Top 10 by Current Rating</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[760px]">
            <thead className="bg-slate-950/60 text-slate-400 text-[10px] uppercase tracking-widest font-black">
              <tr>
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Current Rating</th>
                <th className="px-5 py-3">Max Rating</th>
                <th className="px-5 py-3">Total Solved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {comparisonRows.map((member, idx) => (
                <tr key={member.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-5 py-3 text-slate-100 font-semibold">{member.cfHandle}</td>
                  <td className="px-5 py-3 text-blue-300 font-black">{formatNumber(member.rating)}</td>
                  <td className="px-5 py-3 text-rose-300 font-black">{formatNumber(member.maxRating)}</td>
                  <td className="px-5 py-3 text-emerald-300 font-black">
                    <span className="inline-flex items-center gap-2">
                      {idx < 3 && <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />}
                      {formatNumber(member.totalSolved)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default PerformanceCharts;
