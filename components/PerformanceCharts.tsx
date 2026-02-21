
import React, { useEffect, useRef, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, LineChart, Line } from 'recharts';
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

const PerformanceCharts: React.FC<ChartsProps> = ({ members }) => {
  const chartData = members.map(m => ({
    name: m.cfHandle,
    rating: m.rating,
    maxRating: m.maxRating,
    solved: m.totalSolved,
    solved7d: m.solvedThisWeek,
  })).sort((a, b) => (b.rating - a.rating) || (b.maxRating - a.maxRating));
  const solved7dData = [...chartData].sort((a, b) => (b.solved7d - a.solved7d) || (b.solved - a.solved));
  const totalSolvedData = [...chartData].sort((a, b) => (b.solved - a.solved) || (b.solved7d - a.solved7d));

  const highestMaxRating = members.length > 0
    ? Math.max(...members.map((m) => Math.max(m.maxRating || 0, m.rating || 0)))
    : 1200;
  const averageRating = members.length > 0
    ? Math.round(members.reduce((sum, m) => sum + (m.rating || 0), 0) / members.length)
    : 0;

  const yRatingUpperBound = Math.max(1200, Math.ceil((highestMaxRating + 100) / 200) * 200);
  const solvedChartWidth = Math.max(900, chartData.length * 58);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
      <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-40 h-40 bg-blue-500/10 blur-3xl rounded-full"></div>
        <h3 className="text-lg font-bold mb-4 flex items-center text-slate-100 relative z-10">
          <span className="w-2 h-6 bg-blue-500 rounded-full mr-3"></span>
          Codeforces Rating Distribution
        </h3>
        <div className="flex flex-wrap items-center gap-3 mb-5 relative z-10">
          <div className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-xs text-slate-300">
            Highest Max: <span className="font-black text-blue-300">{highestMaxRating}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-xs text-slate-300">
            Avg Current: <span className="font-black text-cyan-300">{averageRating}</span>
          </div>
        </div>
        <MeasuredChart className="h-[300px] w-full" fallbackMinHeight={260}>
          {({ width, height }) => (
            <BarChart width={width} height={height} data={chartData}>
              <defs>
                <linearGradient id="ratingGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a78bfa" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
                <linearGradient id="maxRatingGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis
                domain={[0, yRatingUpperBound]}
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#f8fafc' }}
                itemStyle={{ color: '#bae6fd' }}
                labelStyle={{ color: '#e2e8f0' }}
                cursor={{ fill: 'transparent' }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: '#cbd5e1' }} />
              <ReferenceLine y={averageRating} stroke="#93c5fd" strokeDasharray="6 4" />
              <Bar dataKey="rating" name="Current" fill="url(#ratingGradient)" radius={[6, 6, 0, 0]} />
              <Bar dataKey="maxRating" name="Max" fill="url(#maxRatingGradient)" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </MeasuredChart>
      </div>

      <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl relative overflow-hidden">
        <div className="absolute -bottom-12 -left-12 w-40 h-40 bg-emerald-500/10 blur-3xl rounded-full"></div>
        <h3 className="text-lg font-bold mb-2 flex items-center text-slate-100">
          <span className="w-2 h-6 bg-emerald-500 rounded-full mr-3"></span>
          Problem Solved Stats
        </h3>
        <p className="text-xs text-slate-400 mb-4">Upper chart: last 7 days solved (descending). Lower chart: total solved (descending). Scroll horizontally to view all members.</p>
        <div className="overflow-x-auto pb-2">
          <div style={{ width: `${solvedChartWidth}px` }} className="bg-slate-900/40 border border-slate-700/60 rounded-xl p-2 space-y-3">
            <div className="h-[180px] rounded-lg border border-slate-700/60 bg-slate-900/30 p-2">
              <p className="text-[10px] uppercase tracking-widest font-black text-amber-300 mb-1">Last 7 Days Solved</p>
              <MeasuredChart className="h-full w-full" fallbackMinHeight={140}>
                {({ width, height }) => (
                  <LineChart width={width} height={height} data={solved7dData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#fbbf24" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#f8fafc' }} />
                    <Line
                      type="monotone"
                      dataKey="solved7d"
                      name="Solved (Last 7 Days)"
                      stroke="#f59e0b"
                      strokeWidth={3}
                      dot={{ r: 3, fill: '#f59e0b' }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                )}
              </MeasuredChart>
            </div>

            <div className="h-[180px] rounded-lg border border-slate-700/60 bg-slate-900/30 p-2">
              <p className="text-[10px] uppercase tracking-widest font-black text-emerald-300 mb-1">Total Solved</p>
              <MeasuredChart className="h-full w-full" fallbackMinHeight={140}>
                {({ width, height }) => (
                  <LineChart width={width} height={height} data={totalSolvedData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#34d399" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#f8fafc' }} />
                    <Line
                      type="monotone"
                      dataKey="solved"
                      name="Total Solved"
                      stroke="#10b981"
                      strokeWidth={3}
                      dot={{ r: 3, fill: '#10b981' }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                )}
              </MeasuredChart>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PerformanceCharts;
