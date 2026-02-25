
import React, { useState, useEffect } from 'react';
import { addAchievement, addEvent, approveMember, approveUpcomingContest, getAchievements, getAllMembers, getEvents, getPendingMembers, getPendingUpcomingContests, getUpcomingContests, getAnnouncementSettings, isSupabaseConfigured, rejectMember, rejectUpcomingContest, removeAchievement, removeEvent, removeMember, removeUpcomingContest, syncLocalFromSupabase, updateAchievement, updateAdminPassword, updateAnnouncementSettings, updateEvent } from '../services/db';
import { Achievement, AchievementPlatform, ClubEvent, Member, UpcomingContest } from '../types';

const AdminPanel: React.FC = () => {
  const useSupabaseAuth = isSupabaseConfigured();
  const [members, setMembers] = useState<Member[]>([]);
  const [pendingMembers, setPendingMembers] = useState<Member[]>([]);
  const [contests, setContests] = useState<UpcomingContest[]>([]);
  const [pendingContests, setPendingContests] = useState<UpcomingContest[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [activeTab, setActiveTab] = useState<'members' | 'contests' | 'events' | 'achievements' | 'settings'>('members');
  const [teamName, setTeamName] = useState('');
  const [memberNames, setMemberNames] = useState('');
  const [contestName, setContestName] = useState('');
  const [platform, setPlatform] = useState<AchievementPlatform>('ICPC');
  const [position, setPosition] = useState('');
  const [totalParticipants, setTotalParticipants] = useState('');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [editingAchievementId, setEditingAchievementId] = useState<string | null>(null);
  const [achievementMsg, setAchievementMsg] = useState({ text: '', type: '' });
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState({ text: '', type: '' });
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementMsg, setAnnouncementMsg] = useState({ text: '', type: '' });
  const [eventTitle, setEventTitle] = useState('');
  const [eventContent, setEventContent] = useState('');
  const [eventLink, setEventLink] = useState('');
  const [eventIsActive, setEventIsActive] = useState(true);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventMsg, setEventMsg] = useState({ text: '', type: '' });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState('');

  const loadData = () => {
    setMembers(getAllMembers());
    setPendingMembers(getPendingMembers());
    setContests(getUpcomingContests());
    setPendingContests(getPendingUpcomingContests());
    setAchievements(getAchievements());
    setEvents(getEvents());
    const announcement = getAnnouncementSettings();
    setAnnouncementEnabled(announcement.enabled);
    setAnnouncementMessage(announcement.message);
  };

  useEffect(() => {
    let isMounted = true;

    const refreshData = async (showLoader: boolean) => {
      if (showLoader && isMounted) setIsRefreshing(true);
      try {
        if (useSupabaseAuth) {
          const ok = await syncLocalFromSupabase();
          if (isMounted) {
            setSyncError(ok ? '' : 'Auto-sync failed. Check admin auth/session and refresh.');
          }
        }
        if (isMounted) loadData();
      } finally {
        if (showLoader && isMounted) setIsRefreshing(false);
      }
    };

    void refreshData(true);

    if (!useSupabaseAuth) {
      return () => {
        isMounted = false;
      };
    }

    const intervalId = window.setInterval(() => {
      void refreshData(false);
    }, 15000);

    const onFocus = () => {
      void refreshData(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshData(false);
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [useSupabaseAuth]);

  const handleDeleteMember = (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to remove ${name} from the club directory?`)) {
      removeMember(id);
      loadData();
    }
  };

  const handleApproveMember = (id: string, name: string) => {
    if (window.confirm(`Approve ${name}'s join request?`)) {
      approveMember(id);
      loadData();
    }
  };

  const handleRejectMember = (id: string, name: string) => {
    if (window.confirm(`Reject ${name}'s join request?`)) {
      rejectMember(id);
      loadData();
    }
  };

  const handleDeleteContest = (id: string, title: string) => {
    if (window.confirm(`Cancel and remove reminder for: ${title}?`)) {
      removeUpcomingContest(id);
      loadData();
    }
  };

  const handleApproveContest = (id: string, title: string) => {
    if (window.confirm(`Approve contest reminder: ${title}?`)) {
      approveUpcomingContest(id);
      loadData();
    }
  };

  const handleRejectContest = (id: string, title: string) => {
    if (window.confirm(`Reject contest reminder: ${title}?`)) {
      rejectUpcomingContest(id);
      loadData();
    }
  };

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword !== confirmPassword) {
      setPwdMsg({ text: 'Passwords do not match or are empty.', type: 'error' });
      return;
    }
    updateAdminPassword(newPassword);
    setPwdMsg({ text: 'Password updated successfully!', type: 'success' });
    setNewPassword('');
    setConfirmPassword('');
    // Optionally log out after password change
    // setAdminLoggedIn(false);
    // window.location.reload();
  };

  const resetAchievementForm = () => {
    setTeamName('');
    setMemberNames('');
    setContestName('');
    setPlatform('ICPC');
    setPosition('');
    setTotalParticipants('');
    setYear(new Date().getFullYear());
    setEditingAchievementId(null);
  };

  const handleAddAchievement = (e: React.FormEvent) => {
    e.preventDefault();
    const rank = Number(position);
    const participants = Number(totalParticipants);

    if (!teamName || !memberNames || !contestName || !position || !totalParticipants || !year) {
      setAchievementMsg({ text: 'Please fill in all achievement fields.', type: 'error' });
      return;
    }
    if (!Number.isFinite(rank) || rank < 1 || !Number.isFinite(participants) || participants < 1 || rank > participants) {
      setAchievementMsg({ text: 'Rank and total participants must be valid numbers, and rank cannot exceed participants.', type: 'error' });
      return;
    }

    const achievementData = {
      teamName: teamName.trim(),
      members: memberNames.trim(),
      contest: contestName.trim(),
      platform,
      position: String(rank),
      topPercent: Number(((rank / participants) * 100).toFixed(2)),
      totalParticipants: participants,
      year: Number(year)
    };

    if (editingAchievementId) {
      const updated = updateAchievement(editingAchievementId, achievementData);
      if (!updated) {
        setAchievementMsg({ text: 'Could not update achievement. Please refresh and try again.', type: 'error' });
        return;
      }
      setAchievementMsg({ text: 'Achievement updated successfully.', type: 'success' });
    } else {
      addAchievement(achievementData);
      setAchievementMsg({ text: 'Achievement added successfully.', type: 'success' });
    }

    resetAchievementForm();
    loadData();
  };

  const handleEditAchievement = (achievement: Achievement) => {
    setEditingAchievementId(achievement.id);
    setTeamName(achievement.teamName);
    setMemberNames(achievement.members);
    setContestName(achievement.contest);
    setPlatform(achievement.platform);
    setPosition(String(achievement.position || ''));
    setTotalParticipants(achievement.totalParticipants !== undefined ? String(achievement.totalParticipants) : '');
    setYear(Number(achievement.year));
    setAchievementMsg({ text: '', type: '' });
    setActiveTab('achievements');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteAchievement = (id: string, team: string, contest: string) => {
    if (window.confirm(`Delete achievement for ${team} at ${contest}?`)) {
      removeAchievement(id);
      loadData();
    }
  };

  const handleSaveAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (announcementEnabled && !announcementMessage.trim()) {
      setAnnouncementMsg({ text: 'Please write an announcement message before enabling it.', type: 'error' });
      return;
    }
    updateAnnouncementSettings(announcementEnabled, announcementMessage.trim());
    setAnnouncementMsg({ text: 'Announcement updated successfully.', type: 'success' });
  };

  const resetEventForm = () => {
    setEventTitle('');
    setEventContent('');
    setEventLink('');
    setEventIsActive(true);
    setEditingEventId(null);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventContent.trim() || !eventLink.trim()) {
      setEventMsg({ text: 'Please fill in title, content, and contest link.', type: 'error' });
      return;
    }

    try {
      new URL(eventLink.trim());
    } catch {
      setEventMsg({ text: 'Contest link must be a valid URL.', type: 'error' });
      return;
    }

    const eventData = {
      title: eventTitle.trim(),
      content: eventContent.trim(),
      contestLink: eventLink.trim(),
      isActive: eventIsActive
    };

    if (editingEventId) {
      const updated = updateEvent(editingEventId, eventData);
      if (!updated) {
        setEventMsg({ text: 'Could not update event. Please refresh and try again.', type: 'error' });
        return;
      }
      setEventMsg({ text: 'Event updated successfully.', type: 'success' });
    } else {
      addEvent(eventData);
      setEventMsg({ text: 'Event created successfully.', type: 'success' });
    }

    resetEventForm();
    loadData();
  };

  const handleEditEvent = (event: ClubEvent) => {
    setEditingEventId(event.id);
    setEventTitle(event.title);
    setEventContent(event.content);
    setEventLink(event.contestLink);
    setEventIsActive(event.isActive);
    setEventMsg({ text: '', type: '' });
    setActiveTab('events');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteEvent = (id: string, title: string) => {
    if (window.confirm(`Delete event: ${title}?`)) {
      removeEvent(id);
      loadData();
    }
  };

  const handleToggleEventStatus = (event: ClubEvent) => {
    const updated = updateEvent(event.id, {
      title: event.title,
      content: event.content,
      contestLink: event.contestLink,
      isActive: !event.isActive
    });

    if (!updated) {
      setEventMsg({ text: 'Could not update event status. Please refresh and try again.', type: 'error' });
      return;
    }

    setEventMsg({ text: event.isActive ? 'Event marked as finished and moved to archive.' : 'Event restored to active list.', type: 'success' });
    loadData();
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">Club Management Console</h1>
          <p className="text-slate-500 text-sm">Administrative oversight and maintenance</p>
        </div>
        <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 flex-wrap gap-1">
          {useSupabaseAuth && (
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  setIsRefreshing(true);
                  try {
                    const ok = await syncLocalFromSupabase();
                    setSyncError(ok ? '' : 'Sync failed. Check admin auth/session.');
                    loadData();
                  } finally {
                    setIsRefreshing(false);
                  }
                })();
              }}
              className="px-4 md:px-6 py-2 rounded-lg text-xs md:text-sm font-bold transition-all text-slate-300 hover:text-white border border-slate-700"
            >
              {isRefreshing ? 'Syncing...' : 'Refresh'}
            </button>
          )}
          <button 
            onClick={() => setActiveTab('members')}
            className={`px-4 md:px-6 py-2 rounded-lg text-xs md:text-sm font-bold transition-all ${activeTab === 'members' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            Members
          </button>
          <button 
            onClick={() => setActiveTab('contests')}
            className={`px-4 md:px-6 py-2 rounded-lg text-xs md:text-sm font-bold transition-all ${activeTab === 'contests' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            Reminders
          </button>
          <button
            onClick={() => setActiveTab('events')}
            className={`px-4 md:px-6 py-2 rounded-lg text-xs md:text-sm font-bold transition-all ${activeTab === 'events' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            Events
          </button>
          <button 
            onClick={() => setActiveTab('settings')}
            className={`px-4 md:px-6 py-2 rounded-lg text-xs md:text-sm font-bold transition-all ${activeTab === 'settings' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            Settings
          </button>
          <button
            onClick={() => setActiveTab('achievements')}
            className={`px-4 md:px-6 py-2 rounded-lg text-xs md:text-sm font-bold transition-all ${activeTab === 'achievements' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            Achievements
          </button>
        </div>
      </div>

      {syncError && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-300 px-4 py-3 rounded-xl text-sm">
          {syncError}
        </div>
      )}

      {activeTab === 'members' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6">
            <h3 className="text-sm font-black text-white uppercase tracking-widest mb-4">Pending Join Requests</h3>
            {pendingMembers.length === 0 ? (
              <div className="text-slate-500 text-sm">No pending requests</div>
            ) : (
              <div className="space-y-4">
                {pendingMembers.map(member => (
                  <div key={member.id} className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="flex items-center space-x-3">
                      <img src={member.avatar} className="w-10 h-10 rounded-full" alt="" />
                      <div>
                        <p className="text-white font-bold text-sm">{member.name}</p>
                        <p className="text-slate-500 text-[10px]">{member.department} | {member.session}</p>
                        <div className="flex items-center space-x-3 mt-1">
                          <span className="text-blue-400 text-xs font-mono">CF: {member.cfHandle}</span>
                          <span className="text-emerald-500 text-xs font-mono">VJ: {member.vjudgeHandle}</span>
                          {member.studentId && <span className="text-amber-400 text-xs font-mono">ID: {member.studentId}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleApproveMember(member.id, member.name)}
                        className="text-emerald-400 hover:text-emerald-300 text-[10px] font-black uppercase tracking-widest px-4 py-2 bg-emerald-500/10 rounded-lg border border-emerald-500/20 hover:bg-emerald-500/20 transition-all"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleRejectMember(member.id, member.name)}
                        className="text-red-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest px-4 py-2 bg-red-500/10 rounded-lg border border-red-500/20 hover:bg-red-500/20 transition-all"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[600px]">
                <thead className="bg-slate-950/50 text-slate-500 text-[10px] font-black uppercase tracking-widest border-b border-slate-800">
                  <tr>
                    <th className="px-4 md:px-8 py-4 md:py-5">Member</th>
                    <th className="px-4 md:px-8 py-4 md:py-5">Handles</th>
                    <th className="px-4 md:px-8 py-4 md:py-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {members.map(member => (
                    <tr key={member.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 md:px-8 py-4">
                        <div className="flex items-center space-x-3">
                          <img src={member.avatar} className="w-10 h-10 rounded-full" alt="" />
                          <div>
                            <p className="text-white font-bold text-sm">{member.name}</p>
                            <p className="text-slate-500 text-[10px]">{member.department} | {member.session}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 md:px-8 py-4">
                        <div className="space-y-0.5">
                          <p className="text-blue-400 text-xs font-mono">CF: {member.cfHandle}</p>
                          <p className="text-emerald-500 text-xs font-mono">VJ: {member.vjudgeHandle}</p>
                          {member.studentId && <p className="text-amber-400 text-xs font-mono">ID: {member.studentId}</p>}
                        </div>
                      </td>
                      <td className="px-4 md:px-8 py-4 text-right">
                        <button 
                          onClick={() => handleDeleteMember(member.id, member.name)}
                          className="text-red-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest px-4 py-2 bg-red-500/10 rounded-lg border border-red-500/20 hover:bg-red-500/20 transition-all"
                        >
                          Expel
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'contests' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6">
            <h3 className="text-sm font-black text-white uppercase tracking-widest mb-4">Pending Contest Requests</h3>
            {pendingContests.length === 0 ? (
              <div className="text-slate-500 text-sm">No pending contests</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                {pendingContests.map(contest => (
                  <div key={contest.id} className="bg-slate-950 border border-slate-800 p-6 rounded-2xl relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-emerald-600"></div>
                    <h3 className="text-white font-bold mb-2">{contest.title}</h3>
                    <p className="text-slate-500 text-xs mb-4">Starting {new Date(contest.startTime).toLocaleString()}</p>
                    <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                      <span className="text-[10px] font-bold text-slate-400">By {contest.createdBy}</span>
                      <a href={contest.vjudgeLink} target="_blank" rel="noreferrer" className="text-blue-400 text-xs font-bold hover:underline">Link</a>
                    </div>
                    <div className="flex items-center space-x-2 mt-4">
                      <button
                        onClick={() => handleApproveContest(contest.id, contest.title)}
                        className="text-emerald-400 hover:text-emerald-300 text-[10px] font-black uppercase tracking-widest px-4 py-2 bg-emerald-500/10 rounded-lg border border-emerald-500/20 hover:bg-emerald-500/20 transition-all"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleRejectContest(contest.id, contest.title)}
                        className="text-red-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest px-4 py-2 bg-red-500/10 rounded-lg border border-red-500/20 hover:bg-red-500/20 transition-all"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {contests.length === 0 ? (
              <div className="col-span-full py-20 text-center bg-slate-900/50 border border-dashed border-slate-800 rounded-3xl">
                <p className="text-slate-500 font-medium">No upcoming community contests scheduled</p>
              </div>
            ) : (
              contests.map(contest => (
                <div key={contest.id} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl relative overflow-hidden group">
                  <div className="absolute top-0 left-0 w-1 h-full bg-blue-600"></div>
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-white font-bold">{contest.title}</h3>
                    <button 
                      onClick={() => handleDeleteContest(contest.id, contest.title)}
                      className="text-slate-500 hover:text-red-500 transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                  <p className="text-slate-500 text-xs mb-4">Starting {new Date(contest.startTime).toLocaleString()}</p>
                  <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400">By {contest.createdBy}</span>
                    <a href={contest.vjudgeLink} target="_blank" rel="noreferrer" className="text-blue-400 text-xs font-bold hover:underline">Link</a>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'events' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-sm font-black text-white uppercase tracking-widest">
                {editingEventId ? 'Edit Event' : 'Create Event'}
              </h3>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Public Event Feed</span>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Event Title</label>
                <input
                  type="text"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                  placeholder="Weekly Contest - 02"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Event Content (Plain Text)</label>
                <textarea
                  value={eventContent}
                  onChange={(e) => setEventContent(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all min-h-28 resize-y"
                  placeholder="Write event details here."
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Contest Link</label>
                <input
                  type="url"
                  value={eventLink}
                  onChange={(e) => setEventLink(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                  placeholder="https://vjudge.net/contest/..."
                />
              </div>

              <label className="inline-flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eventIsActive}
                  onChange={(e) => setEventIsActive(e.target.checked)}
                  className="h-5 w-5 accent-emerald-500"
                />
                <span className="text-xs text-slate-300 font-bold uppercase tracking-widest">Mark as Active Event</span>
              </label>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                {eventMsg.text && (
                  <p className={`text-xs font-bold ${eventMsg.type === 'error' ? 'text-red-500' : 'text-emerald-500'}`}>
                    {eventMsg.text}
                  </p>
                )}
                <div className="w-full sm:w-auto sm:ml-auto flex flex-col sm:flex-row gap-2">
                  {editingEventId && (
                    <button
                      type="button"
                      onClick={resetEventForm}
                      className="w-full sm:w-auto bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs uppercase tracking-widest px-6 py-3 rounded-xl transition-all border border-slate-700"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-widest px-6 py-3 rounded-xl transition-all shadow-lg shadow-blue-900/30"
                  >
                    {editingEventId ? 'Update Event' : 'Create Event'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6">
            <h3 className="text-sm font-black text-white uppercase tracking-widest mb-4">Current Events</h3>
            {events.length === 0 ? (
              <div className="text-slate-500 text-sm">No events created yet.</div>
            ) : (
              <div className="space-y-4">
                {events.map((event) => (
                  <div key={event.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-5">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="text-white font-bold">{event.title}</h4>
                          <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${event.isActive ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-600 bg-slate-800 text-slate-300'}`}>
                            {event.isActive ? 'Active' : 'Archived'}
                          </span>
                        </div>
                        <p className="text-slate-300 text-sm whitespace-pre-wrap">{event.content}</p>
                        <a href={event.contestLink} target="_blank" rel="noreferrer" className="inline-block mt-3 text-blue-300 text-xs font-bold hover:underline">
                          Open contest link
                        </a>
                      </div>
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => handleToggleEventStatus(event)}
                          className={`text-[10px] font-black uppercase tracking-widest px-3 py-2 rounded-lg border transition-all ${event.isActive ? 'text-amber-300 hover:text-amber-200 bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20' : 'text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20'}`}
                        >
                          {event.isActive ? 'Mark Finished' : 'Mark Active'}
                        </button>
                        <button
                          onClick={() => handleEditEvent(event)}
                          className="text-blue-300 hover:text-blue-200 text-[10px] font-black uppercase tracking-widest px-3 py-2 bg-blue-500/10 rounded-lg border border-blue-500/20 hover:bg-blue-500/20 transition-all"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteEvent(event.id, event.title)}
                          className="text-red-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest px-3 py-2 bg-red-500/10 rounded-lg border border-red-500/20 hover:bg-red-500/20 transition-all"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-3xl mx-auto">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-xl">
            <div className="flex items-center space-x-4 mb-8">
              <div className="bg-red-500/10 p-3 rounded-2xl text-red-500 border border-red-500/20">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-bold">Admin Password</h3>
                <p className="text-slate-500 text-xs">Update your management credentials</p>
              </div>
            </div>

            {useSupabaseAuth ? (
              <div className="bg-blue-500/10 border border-blue-500/20 text-blue-300 text-sm rounded-xl p-4">
                Admin credentials are managed by Supabase Auth. Use the Supabase dashboard to change password.
              </div>
            ) : (
            <form onSubmit={handleUpdatePassword} className="space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">New Password</label>
                <input
                  type="password"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-red-500 outline-none transition-all"
                  value={newPassword}
                  autoComplete="new-password"
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Confirm New Password</label>
                <input
                  type="password"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-red-500 outline-none transition-all"
                  value={confirmPassword}
                  autoComplete="new-password"
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              {pwdMsg.text && (
                <p className={`text-xs font-bold text-center ${pwdMsg.type === 'error' ? 'text-red-500' : 'text-emerald-500'}`}>
                  {pwdMsg.text}
                </p>
              )}

              <button
                type="submit"
                className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 rounded-xl transition-all border border-slate-700"
              >
                Update Password
              </button>
            </form>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-xl">
            <div className="bg-red-500/10 p-3 rounded-2xl text-red-500 border border-red-500/20">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 8h10M7 12h10m-6 4h6M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-2">
              <div>
                <h3 className="text-white font-bold">Home Announcement</h3>
                <p className="text-slate-500 text-xs">Show a scrolling message on the home page</p>
              </div>
              <label className="inline-flex items-center gap-3 cursor-pointer">
                <span className="text-xs text-slate-400 font-bold uppercase tracking-widest">Enable</span>
                <input
                  type="checkbox"
                  checked={announcementEnabled}
                  onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                  className="h-5 w-5 accent-emerald-500"
                />
              </label>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Announcement Message</label>
              <textarea
                value={announcementMessage}
                onChange={(e) => setAnnouncementMessage(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-emerald-500 outline-none transition-all min-h-28 resize-y"
                placeholder="Registration for Week 3 contest ends tonight at 11:59 PM."
              />
            </div>

            {announcementMsg.text && (
              <p className={`text-xs font-bold ${announcementMsg.type === 'error' ? 'text-red-500' : 'text-emerald-500'}`}>
                {announcementMsg.text}
              </p>
            )}

            <button
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all border border-emerald-500/30"
            >
              Save Announcement
            </button>
          </form>
          </div>
        </div>
      )}

      {activeTab === 'achievements' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-sm font-black text-white uppercase tracking-widest">
                {editingAchievementId ? 'Edit Team Achievement' : 'Add Team Achievement'}
              </h3>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Official Records</span>
            </div>

            <form onSubmit={handleAddAchievement} className="grid grid-cols-1 gap-5">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Team Name</label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                  placeholder="JSTU CodeMasters"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Contest Name</label>
                <input
                  type="text"
                  value={contestName}
                  onChange={(e) => setContestName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                  placeholder="ICPC Asia Dhaka Regional"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Members</label>
                <textarea
                  value={memberNames}
                  onChange={(e) => setMemberNames(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all min-h-24 resize-y"
                  placeholder="Member One, Member Two, Member Three"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Platform</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as AchievementPlatform)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                >
                  <option value="ICPC">ICPC</option>
                  <option value="NCPC">NCPC</option>
                  <option value="IUPC">IUPC</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Team Rank (Number)</label>
                <input
                  type="number"
                  min="1"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                  placeholder="184"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Total Participants</label>
                <input
                  type="number"
                  min="1"
                  value={totalParticipants}
                  onChange={(e) => setTotalParticipants(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                  placeholder="250"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Calculated Top %</label>
                <input
                  type="text"
                  readOnly
                  value={
                    Number(position) > 0 && Number(totalParticipants) > 0 && Number(position) <= Number(totalParticipants)
                      ? `${((Number(position) / Number(totalParticipants)) * 100).toFixed(2)}%`
                      : '-'
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-amber-300 font-bold outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Year</label>
                <input
                  type="number"
                  min="2000"
                  max="2100"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2">
                {achievementMsg.text && (
                  <p className={`text-xs font-bold ${achievementMsg.type === 'error' ? 'text-red-500' : 'text-emerald-500'}`}>
                    {achievementMsg.text}
                  </p>
                )}
                <div className="w-full sm:w-auto sm:ml-auto flex flex-col sm:flex-row gap-2">
                  {editingAchievementId && (
                    <button
                      type="button"
                      onClick={resetAchievementForm}
                      className="w-full sm:w-auto bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs uppercase tracking-widest px-6 py-3 rounded-xl transition-all border border-slate-700"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-widest px-6 py-3 rounded-xl transition-all shadow-lg shadow-blue-900/30"
                  >
                    {editingAchievementId ? 'Update Achievement' : 'Add Achievement'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[760px] md:min-w-[860px]">
                <thead className="bg-slate-950/50 text-slate-500 text-[10px] font-black uppercase tracking-widest border-b border-slate-800">
                  <tr>
                    <th className="px-6 py-4">Team</th>
                    <th className="px-6 py-4">Members</th>
                    <th className="px-6 py-4">Contest</th>
                    <th className="px-6 py-4">Platform</th>
                    <th className="px-6 py-4">Position</th>
                    <th className="px-6 py-4">Participants</th>
                    <th className="px-6 py-4">Top %</th>
                    <th className="px-6 py-4">Year</th>
                    <th className="px-6 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {achievements.length === 0 ? (
                    <tr>
                      <td className="px-6 py-12 text-sm text-slate-500 text-center" colSpan={9}>
                        No achievements have been added yet.
                      </td>
                    </tr>
                  ) : (
                    achievements.map((achievement) => (
                      <tr key={achievement.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="px-6 py-4 text-white font-bold">{achievement.teamName}</td>
                        <td className="px-6 py-4 text-slate-300 text-sm">{achievement.members}</td>
                        <td className="px-6 py-4 text-slate-300 text-sm">{achievement.contest}</td>
                        <td className="px-6 py-4">
                          <span className="inline-flex px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                            {achievement.platform}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-blue-300 font-bold text-sm">{achievement.position}</td>
                        <td className="px-6 py-4 text-slate-300 font-bold text-sm">{achievement.totalParticipants ?? '-'}</td>
                        <td className="px-6 py-4 text-amber-300 font-bold text-sm">{achievement.topPercent !== undefined ? `${achievement.topPercent}%` : '-'}</td>
                        <td className="px-6 py-4 text-slate-400 font-bold">{achievement.year}</td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => handleEditAchievement(achievement)}
                              className="text-blue-300 hover:text-blue-200 text-[10px] font-black uppercase tracking-widest px-3 py-2 bg-blue-500/10 rounded-lg border border-blue-500/20 hover:bg-blue-500/20 transition-all"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteAchievement(achievement.id, achievement.teamName, achievement.contest)}
                              className="text-red-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest px-3 py-2 bg-red-500/10 rounded-lg border border-red-500/20 hover:bg-red-500/20 transition-all"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
