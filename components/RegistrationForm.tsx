
import React, { useState } from 'react';
import { requestMember } from '../services/db';
import { checkVJudgeHandleExists, fetchCFUserInfo } from '../services/cfApi';

interface RegistrationFormProps {
  onSuccess: () => void;
}

const RegistrationForm: React.FC<RegistrationFormProps> = ({ onSuccess }) => {
  const [formData, setFormData] = useState({
    name: '',
    studentId: '',
    cfHandle: '',
    vjudgeHandle: '',
    department: 'CSE',
    session: '2023-24',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setWarning('');
    setSuccess('');
    setIsSubmitting(true);

    const normalizedData = {
      ...formData,
      name: formData.name.trim(),
      studentId: formData.studentId.trim(),
      cfHandle: formData.cfHandle.trim(),
      vjudgeHandle: formData.vjudgeHandle.trim(),
      department: formData.department.trim(),
      session: formData.session.trim()
    };

    if (!normalizedData.name || !normalizedData.studentId || !normalizedData.cfHandle || !normalizedData.vjudgeHandle) {
      setError('Please fill in all required fields.');
      setIsSubmitting(false);
      return;
    }

    try {
      // Step 1: Verify Codeforces Handle
      const cfUser = await fetchCFUserInfo(normalizedData.cfHandle);
      if (!cfUser) {
        setError(`Codeforces handle "${normalizedData.cfHandle}" not found. Please check and try again.`);
        setIsSubmitting(false);
        return;
      }

      // Step 2: Verify VJudge Handle
      const vjudgeStatus = await checkVJudgeHandleExists(normalizedData.vjudgeHandle);
      if (vjudgeStatus === 'not_found') {
        setError(`VJudge handle "${normalizedData.vjudgeHandle}" not found. Please check and try again.`);
        setIsSubmitting(false);
        return;
      }
      if (vjudgeStatus === 'unverifiable') {
        setWarning('VJudge is temporarily unavailable. Request submitted, but handle will need admin verification.');
      }

      // Step 3: Send join request for admin approval
      await requestMember(normalizedData, cfUser);
      setSuccess('Registration request submitted successfully. Please wait for admin approval.');
      onSuccess();
    } catch (err) {
      const details = err instanceof Error ? err.message : '';
      setError(details ? `Registration failed: ${details}` : 'Registration failed. Could not submit request to shared database.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="text-sm font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
          <input
            required
            type="text"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
            placeholder="John Doe"
            value={formData.name}
            onChange={e => setFormData({ ...formData, name: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-bold text-slate-400 uppercase tracking-wider">Department</label>
          <select
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
            value={formData.department}
            onChange={e => setFormData({ ...formData, department: e.target.value })}
          >
            <option>CSE</option>
            <option>ICT</option>
            <option>EEE</option>
            <option>Math</option>
            <option>Physics</option>
          </select>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-bold text-slate-400 uppercase tracking-wider">Student ID</label>
          <input
            required
            type="text"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
            placeholder="e.g. 2023XXXX"
            value={formData.studentId}
            onChange={e => setFormData({ ...formData, studentId: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-bold text-slate-400 uppercase tracking-wider">Codeforces Handle</label>
          <div className="relative">
            <input
              required
              type="text"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
              placeholder="e.g. tourist"
              value={formData.cfHandle}
              onChange={e => setFormData({ ...formData, cfHandle: e.target.value })}
            />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-bold text-slate-400 uppercase tracking-wider">VJudge Handle</label>
          <input
            required
            type="text"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
            placeholder="vj_handle"
            value={formData.vjudgeHandle}
            onChange={e => setFormData({ ...formData, vjudgeHandle: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-bold text-slate-400 uppercase tracking-wider">Session</label>
          <input
            required
            type="text"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
            placeholder="2023-24"
            value={formData.session}
            onChange={e => setFormData({ ...formData, session: e.target.value })}
          />
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl text-sm font-medium flex items-center">
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {error}
        </div>
      )}

      {warning && (
        <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 px-4 py-3 rounded-xl text-sm font-medium flex items-center">
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
          </svg>
          {warning}
        </div>
      )}

      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 px-4 py-3 rounded-xl text-sm font-medium flex items-center">
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
          </svg>
          {success}
        </div>
      )}

      <button
        disabled={isSubmitting}
        type="submit"
        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-emerald-900/20 transition-all flex items-center justify-center space-x-2"
      >
        {isSubmitting ? (
          <>
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            <span>Verifying Codeforces & VJudge...</span>
          </>
        ) : (
          <>
            <span>Register for the Club</span>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </>
        )}
      </button>
    </form>
  );
};

export default RegistrationForm;
