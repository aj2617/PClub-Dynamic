import { Achievement, ClubEvent, Member, UpcomingContest } from '../types';
import { members as initialMembers } from './mockData';
import { CFUserInfo } from './cfApi';

const MEMBERS_KEY = 'jstu_club_members_v1';
const PENDING_MEMBERS_KEY = 'jstu_club_pending_members_v1';
const UPCOMING_KEY = 'jstu_club_upcoming_v1';
const PENDING_UPCOMING_KEY = 'jstu_club_pending_upcoming_v1';
const ADMIN_SESSION_KEY = 'jstu_admin_session';
const ADMIN_PASSWORD_KEY = 'jstu_admin_password';
const ANNOUNCEMENT_ENABLED_KEY = 'jstu_announcement_enabled';
const ANNOUNCEMENT_MESSAGE_KEY = 'jstu_announcement_message';
const ACHIEVEMENTS_KEY = 'jstu_club_achievements_v1';
const EVENTS_KEY = 'jstu_club_events_v1';
const DEFAULT_ADMIN_PASSWORD = 'JSTU_ADMIN';
const SUPABASE_ACCESS_TOKEN_KEY = 'jstu_supabase_access_token';
const SUPABASE_TOKEN_EXPIRES_AT_KEY = 'jstu_supabase_access_expires_at';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const TABLE_MEMBERS = 'members';
const TABLE_PENDING_MEMBERS = 'pending_members';
const TABLE_UPCOMING = 'upcoming_contests';
const TABLE_PENDING_UPCOMING = 'pending_upcoming_contests';
const TABLE_ACHIEVEMENTS = 'achievements';
const TABLE_EVENTS = 'events';
const TABLE_SETTINGS = 'app_settings';
const DATA_UPDATED_EVENT = 'jstu:data-updated';
const ANNOUNCEMENT_SETTINGS_SELECT = `${TABLE_SETTINGS}?select=key,value&key=in.(announcement_enabled,announcement_message)`;

type AppSetting = {
  key: string;
  value: string;
};

type DbMember = {
  id: string;
  name: string;
  studentid?: string;
  cfhandle: string;
  vjudgehandle: string;
  rating: number;
  maxrating: number;
  rank: string;
  avatar: string;
  totalsolved: number;
  solvedthisweek: number;
  department: string;
  session: string;
};

type DbUpcomingContest = {
  id: string;
  title: string;
  starttime: string;
  vjudgelink: string;
  createdby: string;
  durationminutes: number;
};

type DbAchievement = {
  id: string;
  teamname: string;
  members: string;
  contest: string;
  platform: 'ICPC' | 'NCPC' | 'IUPC';
  position: string;
  toppercent?: number;
  totalparticipants?: number;
  year: number;
  createdat: string;
};

type DbEvent = {
  id: string;
  title: string;
  content: string;
  contestlink: string;
  isactive: boolean;
  createdat: string;
  updatedat: string;
};

const isSupabaseEnabled = (): boolean => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const toDbMember = (member: Member): DbMember => ({
  id: member.id,
  name: member.name,
  studentid: member.studentId || '',
  cfhandle: member.cfHandle,
  vjudgehandle: member.vjudgeHandle,
  rating: member.rating,
  maxrating: member.maxRating,
  rank: member.rank,
  avatar: member.avatar,
  totalsolved: member.totalSolved,
  solvedthisweek: member.solvedThisWeek,
  department: member.department,
  session: member.session
});

const fromDbMember = (row: Partial<DbMember> & Record<string, unknown>): Member => ({
  id: String(row.id || ''),
  name: String(row.name || ''),
  studentId: String(row.studentid || row.studentId || ''),
  cfHandle: String(row.cfhandle || row.cfHandle || ''),
  vjudgeHandle: String(row.vjudgehandle || row.vjudgeHandle || ''),
  rating: Number(row.rating || 800),
  maxRating: Number(row.maxrating || row.maxRating || 800),
  rank: String(row.rank || 'Newbie'),
  avatar: String(row.avatar || ''),
  totalSolved: Number(row.totalsolved || row.totalSolved || 0),
  solvedThisWeek: Number(row.solvedthisweek || row.solvedThisWeek || 0),
  department: String(row.department || ''),
  session: String(row.session || '')
});

const toDbUpcomingContest = (contest: UpcomingContest): DbUpcomingContest => ({
  id: contest.id,
  title: contest.title,
  starttime: contest.startTime,
  vjudgelink: contest.vjudgeLink,
  createdby: contest.createdBy,
  durationminutes: contest.durationMinutes
});

const fromDbUpcomingContest = (row: Partial<DbUpcomingContest> & Record<string, unknown>): UpcomingContest => ({
  id: String(row.id || ''),
  title: String(row.title || ''),
  startTime: String(row.starttime || row.startTime || ''),
  vjudgeLink: String(row.vjudgelink || row.vjudgeLink || ''),
  createdBy: String(row.createdby || row.createdBy || ''),
  durationMinutes: Number(row.durationminutes || row.durationMinutes || 120)
});

const toDbAchievement = (achievement: Achievement): DbAchievement => ({
  id: achievement.id,
  teamname: achievement.teamName,
  members: achievement.members,
  contest: achievement.contest,
  platform: achievement.platform,
  position: achievement.position,
  toppercent: achievement.topPercent,
  totalparticipants: achievement.totalParticipants,
  year: achievement.year,
  createdat: achievement.createdAt
});

const toDbEvent = (event: ClubEvent): DbEvent => ({
  id: event.id,
  title: event.title,
  content: event.content,
  contestlink: event.contestLink,
  isactive: event.isActive,
  createdat: event.createdAt,
  updatedat: event.updatedAt
});

const fromDbAchievement = (row: Partial<DbAchievement> & Record<string, unknown>): Achievement => ({
  id: String(row.id || ''),
  teamName: String(row.teamname || row.teamName || ''),
  members: String(row.members || ''),
  contest: String(row.contest || ''),
  platform: (row.platform as Achievement['platform']) || 'ICPC',
  position: String(row.position || ''),
  topPercent: row.toppercent !== undefined
    ? Number(row.toppercent)
    : (row.topPercent !== undefined ? Number(row.topPercent) : undefined),
  totalParticipants: row.totalparticipants !== undefined
    ? Number(row.totalparticipants)
    : (row.totalParticipants !== undefined ? Number(row.totalParticipants) : undefined),
  year: Number(row.year || new Date().getFullYear()),
  createdAt: String(row.createdat || row.createdAt || new Date().toISOString())
});

const fromDbEvent = (row: Partial<DbEvent> & Record<string, unknown>): ClubEvent => ({
  id: String(row.id || ''),
  title: String(row.title || ''),
  content: String(row.content || ''),
  contestLink: String(row.contestlink || row.contestLink || ''),
  isActive: Boolean(row.isactive ?? row.isActive),
  createdAt: String(row.createdat || row.createdAt || new Date().toISOString()),
  updatedAt: String(row.updatedat || row.updatedAt || new Date().toISOString())
});

const getSupabaseAccessToken = (): string | null => {
  const token = localStorage.getItem(SUPABASE_ACCESS_TOKEN_KEY);
  if (!token) return null;
  const expiresAtRaw = localStorage.getItem(SUPABASE_TOKEN_EXPIRES_AT_KEY);
  if (!expiresAtRaw) return token;
  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt)) return token;
  // 30s leeway
  if (Date.now() >= expiresAt - 30000) return null;
  return token;
};

const setSupabaseSession = (accessToken: string, expiresInSeconds: number) => {
  localStorage.setItem(SUPABASE_ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(SUPABASE_TOKEN_EXPIRES_AT_KEY, String(Date.now() + expiresInSeconds * 1000));
  localStorage.setItem(ADMIN_SESSION_KEY, 'true');
};

const clearSupabaseSession = () => {
  localStorage.removeItem(SUPABASE_ACCESS_TOKEN_KEY);
  localStorage.removeItem(SUPABASE_TOKEN_EXPIRES_AT_KEY);
  localStorage.removeItem(ADMIN_SESSION_KEY);
};

const fireAndForget = (promise: Promise<unknown>, label: string) => {
  promise.catch((error) => {
    console.error(`Supabase sync failed: ${label}`, error);
  });
};

const supabaseRequest = async <T>(
  pathWithQuery: string,
  init?: RequestInit & { requireAuth?: boolean }
): Promise<T> => {
  if (!isSupabaseEnabled()) {
    throw new Error('Supabase is not configured.');
  }

  const accessToken = getSupabaseAccessToken();
  if (init?.requireAuth && !accessToken) {
    throw new Error('Admin auth is required for this action.');
  }
  const requireAuth = Boolean(init?.requireAuth);
  const authToken = requireAuth ? accessToken! : SUPABASE_ANON_KEY!;

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY!,
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    }
  });

  if (!res.ok) {
    const msg = await res.text();
    const normalized = msg ? msg.trim() : '';
    throw new Error(normalized || `HTTP ${res.status}`);
  }

  if (res.status === 204) return [] as T;

  // Some PostgREST responses are successful but intentionally empty
  // (e.g. Prefer: return=minimal), so JSON parsing would fail.
  const raw = await res.text();
  if (!raw.trim()) return [] as T;
  return JSON.parse(raw) as T;
};

const upsertRows = async <T>(table: string, rows: T | T[], requireAuth = false) => {
  const payload = Array.isArray(rows) ? rows : [rows];
  await supabaseRequest(
    `${table}`,
    {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      requireAuth,
      body: JSON.stringify(payload)
    }
  );
};

const insertRows = async <T>(table: string, rows: T | T[], requireAuth = false) => {
  const payload = Array.isArray(rows) ? rows : [rows];
  await supabaseRequest(
    `${table}`,
    {
      method: 'POST',
      headers: {
        Prefer: 'return=minimal'
      },
      requireAuth,
      body: JSON.stringify(payload)
    }
  );
};

const deleteById = async (table: string, id: string, requireAuth = false) => {
  const encoded = encodeURIComponent(id);
  await supabaseRequest(
    `${table}?id=eq.${encoded}`,
    {
      method: 'DELETE',
      headers: {
        Prefer: 'return=minimal'
      },
      requireAuth
    }
  );
};

const deleteByKey = async (table: string, key: string, requireAuth = false) => {
  const encoded = encodeURIComponent(key);
  await supabaseRequest(
    `${table}?key=eq.${encoded}`,
    {
      method: 'DELETE',
      headers: {
        Prefer: 'return=minimal'
      },
      requireAuth
    }
  );
};

const readLocal = <T>(key: string, fallback: T): T => {
  const stored = localStorage.getItem(key);
  if (!stored) return fallback;
  try {
    return JSON.parse(stored) as T;
  } catch (e) {
    console.error(`Failed to parse localStorage key: ${key}`, e);
    return fallback;
  }
};

const writeLocal = <T>(key: string, value: T) => {
  localStorage.setItem(key, JSON.stringify(value));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_UPDATED_EVENT, { detail: { key } }));
  }
};

export const isSupabaseConfigured = (): boolean => isSupabaseEnabled();

export const signInAdminWithSupabase = async (email: string, password: string): Promise<boolean> => {
  if (!isSupabaseEnabled()) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY!,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) return false;

    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token || !data.expires_in) return false;

    setSupabaseSession(data.access_token, data.expires_in);
    return true;
  } catch (error) {
    console.error('Supabase admin login failed.', error);
    return false;
  }
};

export const signOutAdmin = async () => {
  const token = getSupabaseAccessToken();
  if (isSupabaseEnabled() && token) {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY!,
          Authorization: `Bearer ${token}`
        }
      });
    } catch (error) {
      console.error('Supabase logout failed.', error);
    }
  }
  clearSupabaseSession();
};

export const syncLocalFromSupabase = async (): Promise<boolean> => {
  if (!isSupabaseEnabled()) return false;

  try {
    const [membersRows, contestRows, achievementRows, eventRows, publicSettings] = await Promise.all([
      supabaseRequest<Array<Partial<DbMember> & Record<string, unknown>>>(`${TABLE_MEMBERS}?select=*`),
      supabaseRequest<Array<Partial<DbUpcomingContest> & Record<string, unknown>>>(`${TABLE_UPCOMING}?select=*`),
      supabaseRequest<Array<Partial<DbAchievement> & Record<string, unknown>>>(`${TABLE_ACHIEVEMENTS}?select=*`),
      supabaseRequest<Array<Partial<DbEvent> & Record<string, unknown>>>(`${TABLE_EVENTS}?select=*`),
      supabaseRequest<AppSetting[]>(ANNOUNCEMENT_SETTINGS_SELECT)
    ]);

    const remoteMembers = membersRows.map(fromDbMember);
    const remoteAchievements = achievementRows.map(fromDbAchievement);
    const remoteEvents = eventRows.map(fromDbEvent);
    // Supabase is source-of-truth when configured. Replacing local cache
    // ensures deletions from admin are reflected across tabs/devices.
    writeLocal(MEMBERS_KEY, remoteMembers);
    writeLocal(UPCOMING_KEY, contestRows.map(fromDbUpcomingContest));
    writeLocal(ACHIEVEMENTS_KEY, remoteAchievements);
    writeLocal(EVENTS_KEY, remoteEvents);

    const announcementEnabled = publicSettings.find((s) => s.key === 'announcement_enabled')?.value;
    if (announcementEnabled !== undefined) {
      localStorage.setItem(ANNOUNCEMENT_ENABLED_KEY, announcementEnabled === 'true' ? 'true' : 'false');
    }

    const announcementMessage = publicSettings.find((s) => s.key === 'announcement_message')?.value;
    if (announcementMessage !== undefined) {
      localStorage.setItem(ANNOUNCEMENT_MESSAGE_KEY, announcementMessage);
    }

    const token = getSupabaseAccessToken();
    if (token) {
      const [pendingMemberRows, pendingContestRows, settings] = await Promise.all([
        supabaseRequest<Array<Partial<DbMember> & Record<string, unknown>>>(`${TABLE_PENDING_MEMBERS}?select=*`, { requireAuth: true }),
        supabaseRequest<Array<Partial<DbUpcomingContest> & Record<string, unknown>>>(`${TABLE_PENDING_UPCOMING}?select=*`, { requireAuth: true }),
        supabaseRequest<AppSetting[]>(`${TABLE_SETTINGS}?select=key,value`, { requireAuth: true })
      ]);

      const remotePendingMembers = pendingMemberRows.map(fromDbMember);
      writeLocal(PENDING_MEMBERS_KEY, remotePendingMembers);
      writeLocal(PENDING_UPCOMING_KEY, pendingContestRows.map(fromDbUpcomingContest));

      const adminPassword = settings.find((s) => s.key === 'admin_password')?.value;
      if (adminPassword) {
        localStorage.setItem(ADMIN_PASSWORD_KEY, adminPassword);
      }
    }

    return true;
  } catch (error) {
    console.error('Failed to load initial data from Supabase.', error);
    return false;
  }
};

export const getStoredMembers = (): Member[] => readLocal<Member[]>(MEMBERS_KEY, []);

export const getPendingMembers = (): Member[] => readLocal<Member[]>(PENDING_MEMBERS_KEY, []);

export const getAllMembers = (): Member[] => {
  const stored = getStoredMembers();
  const storedIds = new Set(stored.map((m) => m.id));
  const uniqueInitial = initialMembers.filter((m) => !storedIds.has(m.id));
  return [...uniqueInitial, ...stored];
};

export const requestMember = async (
  memberData: Omit<Member, 'id' | 'rating' | 'maxRating' | 'rank' | 'totalSolved' | 'solvedThisWeek' | 'avatar'>,
  cfData: CFUserInfo | null
): Promise<Member> => {
  const newMember: Member = {
    ...memberData,
    id: crypto.randomUUID(),
    rating: cfData?.rating || 800,
    maxRating: cfData?.maxRating || 800,
    rank: cfData?.rank || 'Newbie',
    avatar: cfData?.titlePhoto || `https://api.dicebear.com/7.x/avataaars/svg?seed=${memberData.cfHandle}`,
    totalSolved: 0,
    solvedThisWeek: 0
  };

  const current = getPendingMembers();
  writeLocal(PENDING_MEMBERS_KEY, [...current, newMember]);

  if (isSupabaseEnabled()) {
    try {
      await insertRows(TABLE_PENDING_MEMBERS, toDbMember(newMember));
    } catch (error) {
      const rollback = getPendingMembers().filter((m) => m.id !== newMember.id);
      writeLocal(PENDING_MEMBERS_KEY, rollback);
      throw error;
    }
  }
  return newMember;
};

export const approveMember = (id: string) => {
  const pending = getPendingMembers();
  const approved = pending.find((m) => m.id === id);
  if (!approved) return;

  const updatedPending = pending.filter((m) => m.id !== id);
  writeLocal(PENDING_MEMBERS_KEY, updatedPending);
  const current = getStoredMembers();
  writeLocal(MEMBERS_KEY, [...current, approved]);

  if (isSupabaseEnabled()) {
    fireAndForget(
      Promise.all([
        deleteById(TABLE_PENDING_MEMBERS, id, true),
        upsertRows(TABLE_MEMBERS, toDbMember(approved), true)
      ]),
      'approveMember'
    );
  }
};

export const rejectMember = (id: string) => {
  const pending = getPendingMembers();
  const updatedPending = pending.filter((m) => m.id !== id);
  writeLocal(PENDING_MEMBERS_KEY, updatedPending);

  if (isSupabaseEnabled()) {
    fireAndForget(deleteById(TABLE_PENDING_MEMBERS, id, true), 'rejectMember');
  }
};

export const removeMember = (id: string) => {
  const current = getStoredMembers();
  const filtered = current.filter((m) => m.id !== id);
  writeLocal(MEMBERS_KEY, filtered);

  if (isSupabaseEnabled()) {
    fireAndForget(deleteById(TABLE_MEMBERS, id, true), 'removeMember');
  }
};

export const updateMemberData = (id: string, updates: Partial<Member>) => {
  const currentStored = getStoredMembers();
  const updatedStored = currentStored.map((m) => (m.id === id ? { ...m, ...updates } : m));
  writeLocal(MEMBERS_KEY, updatedStored);

  if (isSupabaseEnabled()) {
    const updatedMember = updatedStored.find((m) => m.id === id);
    if (updatedMember && getSupabaseAccessToken()) {
      fireAndForget(upsertRows(TABLE_MEMBERS, toDbMember(updatedMember), true), 'updateMemberData');
    }
  }
};

export const saveUpcomingContest = (contest: UpcomingContest) => {
  const current = readLocal<UpcomingContest[]>(UPCOMING_KEY, []);
  writeLocal(UPCOMING_KEY, [...current, contest]);

  if (isSupabaseEnabled()) {
    fireAndForget(upsertRows(TABLE_UPCOMING, toDbUpcomingContest(contest), true), 'saveUpcomingContest');
  }
};

export const getPendingUpcomingContests = (): UpcomingContest[] => readLocal<UpcomingContest[]>(PENDING_UPCOMING_KEY, []);

export const requestUpcomingContest = async (contest: UpcomingContest): Promise<void> => {
  const current = getPendingUpcomingContests();
  writeLocal(PENDING_UPCOMING_KEY, [...current, contest]);

  if (isSupabaseEnabled()) {
    try {
      await insertRows(TABLE_PENDING_UPCOMING, toDbUpcomingContest(contest));
    } catch (error) {
      const rollback = getPendingUpcomingContests().filter((c) => c.id !== contest.id);
      writeLocal(PENDING_UPCOMING_KEY, rollback);
      throw error;
    }
  }
};

export const approveUpcomingContest = (id: string) => {
  const pending = getPendingUpcomingContests();
  const approved = pending.find((c) => c.id === id);
  if (!approved) return;

  const updatedPending = pending.filter((c) => c.id !== id);
  writeLocal(PENDING_UPCOMING_KEY, updatedPending);

  const current = readLocal<UpcomingContest[]>(UPCOMING_KEY, []);
  writeLocal(UPCOMING_KEY, [...current, approved]);

  if (isSupabaseEnabled()) {
    fireAndForget(
      Promise.all([
        deleteById(TABLE_PENDING_UPCOMING, id, true),
        upsertRows(TABLE_UPCOMING, toDbUpcomingContest(approved), true)
      ]),
      'approveUpcomingContest'
    );
  }
};

export const rejectUpcomingContest = (id: string) => {
  const pending = getPendingUpcomingContests();
  const updatedPending = pending.filter((c) => c.id !== id);
  writeLocal(PENDING_UPCOMING_KEY, updatedPending);

  if (isSupabaseEnabled()) {
    fireAndForget(deleteById(TABLE_PENDING_UPCOMING, id, true), 'rejectUpcomingContest');
  }
};

export const removeUpcomingContest = (id: string) => {
  const current = readLocal<UpcomingContest[]>(UPCOMING_KEY, []);
  const filtered = current.filter((c) => c.id !== id);
  writeLocal(UPCOMING_KEY, filtered);

  if (isSupabaseEnabled()) {
    fireAndForget(deleteById(TABLE_UPCOMING, id, true), 'removeUpcomingContest');
  }
};

export const getUpcomingContests = (): UpcomingContest[] => {
  const contests = readLocal<UpcomingContest[]>(UPCOMING_KEY, []);
  const now = new Date();
  return contests.filter((c) => {
    const startTime = new Date(c.startTime);
    const duration = c.durationMinutes || 120;
    const endTime = new Date(startTime.getTime() + duration * 60000);
    return endTime > now;
  }).sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
};

export const getArchivedContests = (): UpcomingContest[] => {
  const contests = readLocal<UpcomingContest[]>(UPCOMING_KEY, []);
  const now = new Date();
  return contests.filter((c) => {
    const startTime = new Date(c.startTime);
    const duration = c.durationMinutes || 120;
    const endTime = new Date(startTime.getTime() + duration * 60000);
    return endTime <= now;
  }).sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
};

export const getEvents = (): ClubEvent[] => {
  const events = readLocal<ClubEvent[]>(EVENTS_KEY, []);
  return [...events].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
};

export const getActiveEvents = (): ClubEvent[] => {
  return getEvents().filter((event) => event.isActive);
};

export const addEvent = (
  eventData: Omit<ClubEvent, 'id' | 'createdAt' | 'updatedAt'>
): ClubEvent => {
  const now = new Date().toISOString();
  const newEvent: ClubEvent = {
    ...eventData,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now
  };

  const current = getEvents();
  writeLocal(EVENTS_KEY, [newEvent, ...current]);

  if (isSupabaseEnabled()) {
    fireAndForget(upsertRows(TABLE_EVENTS, toDbEvent(newEvent), true), 'addEvent');
  }

  return newEvent;
};

export const updateEvent = (
  id: string,
  eventData: Omit<ClubEvent, 'id' | 'createdAt' | 'updatedAt'>
): ClubEvent | null => {
  const current = getEvents();
  const existing = current.find((event) => event.id === id);
  if (!existing) return null;

  const updatedEvent: ClubEvent = {
    ...existing,
    ...eventData,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString()
  };

  const updatedList = current.map((event) => (event.id === id ? updatedEvent : event));
  writeLocal(EVENTS_KEY, updatedList);

  if (isSupabaseEnabled()) {
    fireAndForget(upsertRows(TABLE_EVENTS, toDbEvent(updatedEvent), true), 'updateEvent');
  }

  return updatedEvent;
};

export const removeEvent = (id: string) => {
  const current = getEvents();
  const filtered = current.filter((event) => event.id !== id);
  writeLocal(EVENTS_KEY, filtered);

  if (isSupabaseEnabled()) {
    fireAndForget(deleteById(TABLE_EVENTS, id, true), 'removeEvent');
  }
};

export const getAchievements = (): Achievement[] => {
  const achievements = readLocal<Achievement[]>(ACHIEVEMENTS_KEY, []);
  return achievements.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
};

export const addAchievement = (
  achievementData: Omit<Achievement, 'id' | 'createdAt'>
): Achievement => {
  const newAchievement: Achievement = {
    ...achievementData,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString()
  };

  const current = getAchievements();
  writeLocal(ACHIEVEMENTS_KEY, [newAchievement, ...current]);

  if (isSupabaseEnabled()) {
    fireAndForget(upsertRows(TABLE_ACHIEVEMENTS, toDbAchievement(newAchievement), true), 'addAchievement');
  }
  return newAchievement;
};

export const updateAchievement = (
  id: string,
  achievementData: Omit<Achievement, 'id' | 'createdAt'>
): Achievement | null => {
  const current = getAchievements();
  const existing = current.find((a) => a.id === id);
  if (!existing) return null;

  const updatedAchievement: Achievement = {
    ...existing,
    ...achievementData,
    id: existing.id,
    createdAt: existing.createdAt
  };

  const updatedList = current.map((a) => (a.id === id ? updatedAchievement : a));
  writeLocal(ACHIEVEMENTS_KEY, updatedList);

  if (isSupabaseEnabled()) {
    fireAndForget(upsertRows(TABLE_ACHIEVEMENTS, toDbAchievement(updatedAchievement), true), 'updateAchievement');
  }

  return updatedAchievement;
};

export const removeAchievement = (id: string) => {
  const current = getAchievements();
  const filtered = current.filter((a) => a.id !== id);
  writeLocal(ACHIEVEMENTS_KEY, filtered);

  if (isSupabaseEnabled()) {
    fireAndForget(deleteById(TABLE_ACHIEVEMENTS, id, true), 'removeAchievement');
  }
};

export const setAdminLoggedIn = (status: boolean) => {
  if (isSupabaseEnabled()) {
    if (!status) clearSupabaseSession();
    return;
  }
  if (status) {
    localStorage.setItem(ADMIN_SESSION_KEY, 'true');
  } else {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  }
};

export const isAdminLoggedIn = (): boolean => {
  if (isSupabaseEnabled()) {
    return Boolean(getSupabaseAccessToken());
  }
  return localStorage.getItem(ADMIN_SESSION_KEY) === 'true';
};

export const getAdminPassword = (): string => localStorage.getItem(ADMIN_PASSWORD_KEY) || DEFAULT_ADMIN_PASSWORD;

export const updateAdminPassword = (newPassword: string) => {
  // Local mode only. In Supabase mode, password should be managed in Supabase Auth.
  if (isSupabaseEnabled()) return;
  localStorage.setItem(ADMIN_PASSWORD_KEY, newPassword);
};

export const getAnnouncementSettings = (): { enabled: boolean; message: string } => ({
  enabled: localStorage.getItem(ANNOUNCEMENT_ENABLED_KEY) === 'true',
  message: localStorage.getItem(ANNOUNCEMENT_MESSAGE_KEY) || ''
});

export const updateAnnouncementSettings = (enabled: boolean, message: string) => {
  localStorage.setItem(ANNOUNCEMENT_ENABLED_KEY, enabled ? 'true' : 'false');
  localStorage.setItem(ANNOUNCEMENT_MESSAGE_KEY, message);

  if (isSupabaseEnabled() && getSupabaseAccessToken()) {
    fireAndForget(
      upsertRows(
        TABLE_SETTINGS,
        [
          { key: 'announcement_enabled', value: enabled ? 'true' : 'false' },
          { key: 'announcement_message', value: message }
        ],
        true
      ),
      'updateAnnouncementSettings'
    );
  }
};
