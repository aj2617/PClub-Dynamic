
import React, { useState } from 'react';
import { setAdminLoggedIn, getAdminPassword, isSupabaseConfigured, signInAdminWithSupabase } from '../services/db';

interface AdminLoginProps {
  onLogin: () => void;
}

const AdminLogin: React.FC<AdminLoginProps> = ({ onLogin }) => {
  const useSupabaseAuth = isSupabaseConfigured();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (useSupabaseAuth) {
      if (!email || !password) {
        setError('Email and password are required.');
        return;
      }

      const ok = await signInAdminWithSupabase(email.trim(), password);
      if (ok) {
        onLogin();
      } else {
        setError('Invalid admin email or password.');
      }
      return;
    }

    const currentPassword = getAdminPassword();
    if (password !== currentPassword) {
      setError('Invalid Administrative Credentials');
      return;
    }

    setAdminLoggedIn(true);
    onLogin();
  };

  return (
    <div className="max-w-md mx-auto py-20 px-4">
      <div className="bg-slate-900 border border-slate-800 p-8 rounded-[2.5rem] shadow-2xl">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-red-500/20">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-2xl font-black text-white">Admin Portal</h2>
          <p className="text-slate-500 text-sm mt-2">Enter club management password</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          {useSupabaseAuth && (
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Admin Email</label>
              <input
                type="email"
                autoFocus
                autoComplete="username"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-red-500 outline-none transition-all"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Master Password</label>
            <input
              type="password"
              autoFocus={!useSupabaseAuth}
              autoComplete="current-password"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-red-500 outline-none transition-all text-center"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="text-red-500 text-xs font-bold text-center">{error}</p>}

          <button
            type="submit"
            className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 rounded-xl transition-all border border-slate-700"
          >
            Authenticate
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;
