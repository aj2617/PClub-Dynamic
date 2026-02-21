
import React from 'react';
import { Member } from '../types';

interface MemberCardProps {
  member: Member;
  onClick: (member: Member) => void;
}

const MemberCard: React.FC<MemberCardProps> = ({ member, onClick }) => {
  const getRankColor = (rank: string) => {
    const r = rank.toLowerCase();
    if (r.includes('candidate master')) return 'text-purple-400';
    if (r.includes('expert')) return 'text-blue-400';
    if (r.includes('specialist')) return 'text-cyan-400';
    if (r.includes('pupil')) return 'text-green-400';
    return 'text-gray-400';
  };

  return (
    <div 
      onClick={() => onClick(member)}
      className="bg-slate-800 border border-slate-700 rounded-xl p-5 hover:border-emerald-500 transition-all cursor-pointer group flex items-center space-x-4"
    >
      <img 
        src={member.avatar} 
        alt={member.name} 
        className="w-16 h-16 rounded-full border-2 border-slate-600 group-hover:border-emerald-500 transition-colors"
      />
      <div className="flex-1">
        <h3 className="text-lg font-bold text-slate-100">{member.name}</h3>
        <p className="text-xs text-slate-400 font-medium">@{member.cfHandle}</p>
        <div className="mt-2 flex items-center justify-between">
          <span className={`text-sm font-bold ${getRankColor(member.rank)}`}>
            {member.rank}
          </span>
          <span className="text-sm font-mono bg-slate-700 px-2 py-0.5 rounded text-slate-200">
            {member.rating}
          </span>
        </div>
      </div>
    </div>
  );
};

export default MemberCard;
