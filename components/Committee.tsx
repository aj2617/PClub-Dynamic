
import React from 'react';
import { committee } from '../services/mockData';

const Committee: React.FC = () => {
  return (
    <div className="space-y-16 animate-in fade-in duration-700">
      <div className="text-center max-w-3xl mx-auto">
        <h1 className="text-4xl font-black text-white mb-4">Management Committee</h1>
        <p className="text-slate-400">The brilliant minds guiding and leading the JSTU Programming Club towards excellence in competitive programming.</p>
      </div>

      {/* Patrons */}
      <section className="space-y-8">
        <h2 className="text-xl font-bold text-center text-emerald-500 uppercase tracking-[0.2em] mb-12">Advisory Panel</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {committee.patrons.map((patron, idx) => (
            <div key={idx} className="bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-700 p-8 rounded-3xl shadow-xl relative overflow-hidden group hover:border-emerald-500 transition-all">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <svg className="w-24 h-24 text-emerald-500" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2L1 12h3v9h6v-6h4v6h6v-9h3L12 2z"/>
                </svg>
              </div>
              <span className="text-xs font-black text-emerald-500 uppercase tracking-widest block mb-2">{patron.role}</span>
              <h3 className="text-2xl font-bold text-white mb-2">{patron.name}</h3>
              <p className="text-slate-400 text-sm">{patron.designation}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Moderators */}
      <section className="space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {committee.moderators.map((mod, idx) => (
            <div key={idx} className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-xl hover:border-blue-500 transition-all">
              <span className="text-xs font-black text-blue-500 uppercase tracking-widest block mb-2">{mod.role}</span>
              <h3 className="text-xl font-bold text-white mb-2">{mod.name}</h3>
              <p className="text-slate-400 text-sm">{mod.designation}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Executive Body */}
      <section className="space-y-12">
        <h2 className="text-xl font-bold text-center text-emerald-500 uppercase tracking-[0.2em]">Executive Board</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {committee.executive.map((exec, idx) => (
            <div key={idx} className={`
              p-6 rounded-2xl border transition-all hover:scale-[1.02]
              ${idx === 0 ? 'bg-emerald-600/10 border-emerald-500/30 col-span-1 md:col-span-2 lg:col-span-3 text-center' : 'bg-slate-900 border-slate-800'}
            `}>
              <span className={`text-[10px] font-black uppercase tracking-widest block mb-2 ${idx === 0 ? 'text-emerald-500' : 'text-slate-500'}`}>
                {exec.role}
              </span>
              <h3 className={`font-bold text-white ${idx === 0 ? 'text-2xl' : 'text-lg'}`}>
                {exec.name}
              </h3>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Committee;
