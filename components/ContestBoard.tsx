import React from 'react';
import { WeeklyContest } from '../types';

interface ContestBoardProps {
  contest: WeeklyContest;
}

const ContestBoard: React.FC<ContestBoardProps> = ({ contest }) => {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
      <div className="bg-slate-800 p-4 border-b border-slate-700 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-emerald-400">{contest.title}</h2>
          <p className="text-xs text-slate-400 uppercase tracking-widest">{contest.platform} • {contest.date}</p>
        </div>
        <div className="flex items-center gap-2">
          {contest.contestLink && (
            <a
              href={contest.contestLink}
              target="_blank"
              rel="noreferrer"
              className="bg-blue-500/10 text-blue-300 px-3 py-1 rounded-full text-xs font-bold border border-blue-500/30 hover:bg-blue-500/20 transition-all"
            >
              Contest Link
            </a>
          )}
          <div className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-xs font-bold border border-emerald-500/20">
            Rankings
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[620px]">
          <thead className="bg-slate-950/50 text-slate-500 text-xs font-bold uppercase tracking-wider">
            <tr>
              <th className="px-4 sm:px-6 py-4">Rank</th>
              <th className="px-4 sm:px-6 py-4">Handle</th>
              <th className="px-4 sm:px-6 py-4">Solved</th>
              <th className="px-4 sm:px-6 py-4">Penalty</th>
              <th className="px-4 sm:px-6 py-4">Performance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {contest.results.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 sm:px-6 py-8 text-center text-slate-500 text-sm">
                  Leaderboard not available yet for club handles in this contest.
                </td>
              </tr>
            ) : (
              contest.results.map((res, idx) => (
                <tr key={idx} className="hover:bg-slate-800/50 transition-colors group">
                  <td className="px-4 sm:px-6 py-4">
                    <span
                      className={`
                      w-8 h-8 flex items-center justify-center rounded-full font-bold
                      ${res.rank === 1 ? 'bg-yellow-500/20 text-yellow-500 border border-yellow-500/30' :
                        res.rank === 2 ? 'bg-slate-300/20 text-slate-300 border border-slate-300/30' :
                        res.rank === 3 ? 'bg-orange-500/20 text-orange-500 border border-orange-500/30' :
                        'text-slate-500'}
                    `}
                    >
                      {res.rank}
                    </span>
                  </td>
                  <td className="px-4 sm:px-6 py-4 font-mono font-medium text-emerald-300 group-hover:text-emerald-400">
                    {res.handle}
                  </td>
                  <td className="px-4 sm:px-6 py-4 font-bold text-slate-200">
                    {res.solved}
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-slate-400">
                    {res.penalty}
                  </td>
                  <td className="px-4 sm:px-6 py-4">
                    <span className="text-xs font-semibold px-2 py-1 bg-slate-800 border border-slate-700 rounded text-slate-300">
                      {res.performance}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ContestBoard;
