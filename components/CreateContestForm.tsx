
import React, { useState } from 'react';
import { requestUpcomingContest } from '../services/db';
import { UpcomingContest } from '../types';

interface CreateContestFormProps {
  onSuccess: () => void;
}

const CreateContestForm: React.FC<CreateContestFormProps> = ({ onSuccess }) => {
  const [formData, setFormData] = useState({
    title: '',
    startTime: '',
    vjudgeLink: '',
    durationMinutes: 120,
    createdBy: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!formData.title || !formData.startTime || !formData.vjudgeLink) return;

    const newContest: UpcomingContest = {
      ...formData,
      id: crypto.randomUUID(),
    };

    setIsSubmitting(true);
    try {
      await requestUpcomingContest(newContest);
      onSuccess();
    } catch (err) {
      const details = err instanceof Error ? err.message : '';
      setError(details ? `Could not submit contest request: ${details}` : 'Could not submit contest request to shared database.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Contest Title</label>
          <input
            required
            type="text"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 outline-none transition-all"
            placeholder="e.g. Binary Search Marathon"
            value={formData.title}
            onChange={e => setFormData({ ...formData, title: e.target.value })}
          />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Start Date & Time</label>
            <input
              required
              type="datetime-local"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 outline-none transition-all"
              value={formData.startTime}
              onChange={e => setFormData({ ...formData, startTime: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Duration (Minutes)</label>
            <input
              required
              type="number"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 outline-none transition-all"
              value={formData.durationMinutes}
              onChange={e => setFormData({ ...formData, durationMinutes: parseInt(e.target.value) })}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">VJudge Link</label>
          <input
            required
            type="url"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 outline-none transition-all"
            placeholder="https://vjudge.net/contest/..."
            value={formData.vjudgeLink}
            onChange={e => setFormData({ ...formData, vjudgeLink: e.target.value })}
          />
        </div>

        <div>
          <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Organizer Name</label>
          <input
            required
            type="text"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 outline-none transition-all"
            placeholder="Your Name/Handle"
            value={formData.createdBy}
            onChange={e => setFormData({ ...formData, createdBy: e.target.value })}
          />
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl text-sm font-medium">
          {error}
        </div>
      )}

      <button
        disabled={isSubmitting}
        type="submit"
        className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white font-bold py-4 rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span>{isSubmitting ? 'Submitting...' : 'Schedule Contest'}</span>
      </button>
    </form>
  );
};

export default CreateContestForm;
