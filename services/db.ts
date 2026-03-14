import { Achievement, ClubEvent, Member, UpcomingContest } from '../types';
import { members as initialMembers } from './mockData';
import { CFUserInfo } from './cfApi';

const DATA_UPDATED_EVENT = 'jstu:data-updated';

type DataSnapshot = {
  adminAuthenticated: boolean;
  members: Member[];
  pendingMembers: Member[];
  upcomingContests: UpcomingContest[];
  pendingUpcomingContests: UpcomingContest[];
  achievements: Achievement[];
  events: ClubEvent[];
  announcement: {
    enabled: boolean;
    message: string;
  };
};

const defaultSnapshot: DataSnapshot = {
  adminAuthenticated: false,
  members: [],
  pendingMembers: [],
  upcomingContests: [],
  pendingUpcomingContests: [],
  achievements: [],
  events: [],
  announcement: {
    enabled: false,
    message: ''
  }
};

let cache: DataSnapshot = { ...defaultSnapshot };

const emitDataUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_UPDATED_EVENT));
  }
};

const updateCache = (next: DataSnapshot) => {
  cache = next;
  emitDataUpdated();
};

const parseErrorMessage = async (res: Response) => {
  const text = (await res.text()).trim();
  if (!text) return `HTTP ${res.status}`;
  try {
    const json = JSON.parse(text) as { error?: string };
    return json.error || text;
  } catch {
    return text;
  }
};

const requestJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    }
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
};

const postJson = async (path: string, body?: unknown, method = 'POST') => {
  await requestJson(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
};

const requestVoid = async (path: string, init?: RequestInit) => {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
};

const mergeInitialMembers = (members: Member[]): Member[] => {
  const ids = new Set(members.map((member) => member.id));
  const seeded = initialMembers.filter((member) => !ids.has(member.id));
  return [...seeded, ...members];
};

export const isSupabaseConfigured = (): boolean => true;

export const syncLocalFromSupabase = async (): Promise<boolean> => {
  try {
    const snapshot = await requestJson<DataSnapshot>('/api/data');
    updateCache({
      ...defaultSnapshot,
      ...snapshot,
      members: snapshot.members || [],
      pendingMembers: snapshot.pendingMembers || [],
      upcomingContests: snapshot.upcomingContests || [],
      pendingUpcomingContests: snapshot.pendingUpcomingContests || [],
      achievements: snapshot.achievements || [],
      events: snapshot.events || [],
      announcement: snapshot.announcement || defaultSnapshot.announcement
    });
    return true;
  } catch (error) {
    console.error('Failed to sync app data from server.', error);
    return false;
  }
};

export const loginAdmin = async (password: string): Promise<boolean> => {
  try {
    await postJson('/api/admin/login', { password: password.trim() });
    return await syncLocalFromSupabase();
  } catch (error) {
    console.error('Admin login failed.', error);
    return false;
  }
};

export const signInAdminWithSupabase = async (_email: string, password: string): Promise<boolean> => (
  loginAdmin(password)
);

export const signOutAdmin = async () => {
  try {
    await requestVoid('/api/admin/logout', { method: 'POST' });
  } catch (error) {
    console.error('Admin logout failed.', error);
  } finally {
    cache = { ...cache, adminAuthenticated: false, pendingMembers: [], pendingUpcomingContests: [] };
    emitDataUpdated();
  }
};

export const getStoredMembers = (): Member[] => cache.members;

export const getPendingMembers = (): Member[] => cache.pendingMembers;

export const getAllMembers = (): Member[] => mergeInitialMembers(cache.members);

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

  await postJson('/api/members/request', newMember);
  await syncLocalFromSupabase();
  return newMember;
};

export const approveMember = async (id: string) => {
  await postJson(`/api/admin/members/${encodeURIComponent(id)}/approve`);
  await syncLocalFromSupabase();
};

export const rejectMember = async (id: string) => {
  await requestVoid(`/api/admin/members/pending/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await syncLocalFromSupabase();
};

export const removeMember = async (id: string) => {
  await requestVoid(`/api/admin/members/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await syncLocalFromSupabase();
};

export const updateMemberData = async (id: string, updates: Partial<Member>) => {
  const member = getAllMembers().find((item) => item.id === id);
  if (!member) return;
  await postJson(`/api/admin/members/${encodeURIComponent(id)}`, { ...member, ...updates }, 'PUT');
  await syncLocalFromSupabase();
};

export const saveUpcomingContest = async (contest: UpcomingContest) => {
  await postJson('/api/admin/contests', contest);
  await syncLocalFromSupabase();
};

export const getPendingUpcomingContests = (): UpcomingContest[] => cache.pendingUpcomingContests;

export const requestUpcomingContest = async (contest: UpcomingContest): Promise<void> => {
  await postJson('/api/contests/request', contest);
  await syncLocalFromSupabase();
};

export const approveUpcomingContest = async (id: string) => {
  await postJson(`/api/admin/contests/${encodeURIComponent(id)}/approve`);
  await syncLocalFromSupabase();
};

export const rejectUpcomingContest = async (id: string) => {
  await requestVoid(`/api/admin/contests/pending/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await syncLocalFromSupabase();
};

export const removeUpcomingContest = async (id: string) => {
  await requestVoid(`/api/admin/contests/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await syncLocalFromSupabase();
};

export const getUpcomingContests = (): UpcomingContest[] => {
  const now = new Date();
  return cache.upcomingContests
    .filter((contest) => {
      const startTime = new Date(contest.startTime);
      const endTime = new Date(startTime.getTime() + (contest.durationMinutes || 120) * 60000);
      return endTime > now;
    })
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
};

export const getArchivedContests = (): UpcomingContest[] => {
  const now = new Date();
  return cache.upcomingContests
    .filter((contest) => {
      const startTime = new Date(contest.startTime);
      const endTime = new Date(startTime.getTime() + (contest.durationMinutes || 120) * 60000);
      return endTime <= now;
    })
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
};

export const getEvents = (): ClubEvent[] => (
  [...cache.events].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
);

export const getActiveEvents = (): ClubEvent[] => getEvents().filter((event) => event.isActive);

export const addEvent = async (
  eventData: Omit<ClubEvent, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ClubEvent> => {
  const now = new Date().toISOString();
  const newEvent: ClubEvent = {
    ...eventData,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now
  };

  await postJson('/api/admin/events', newEvent);
  await syncLocalFromSupabase();
  return newEvent;
};

export const updateEvent = async (
  id: string,
  eventData: Omit<ClubEvent, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ClubEvent | null> => {
  const existing = getEvents().find((event) => event.id === id);
  if (!existing) return null;

  const updatedEvent: ClubEvent = {
    ...existing,
    ...eventData,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString()
  };

  await postJson('/api/admin/events', updatedEvent);
  await syncLocalFromSupabase();
  return updatedEvent;
};

export const removeEvent = async (id: string) => {
  await requestVoid(`/api/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await syncLocalFromSupabase();
};

export const getAchievements = (): Achievement[] => {
  const achievements = [...cache.achievements];
  return achievements.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
};

export const addAchievement = async (
  achievementData: Omit<Achievement, 'id' | 'createdAt'>
): Promise<Achievement> => {
  const newAchievement: Achievement = {
    ...achievementData,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString()
  };

  await postJson('/api/admin/achievements', newAchievement);
  await syncLocalFromSupabase();
  return newAchievement;
};

export const updateAchievement = async (
  id: string,
  achievementData: Omit<Achievement, 'id' | 'createdAt'>
): Promise<Achievement | null> => {
  const existing = getAchievements().find((achievement) => achievement.id === id);
  if (!existing) return null;

  const updatedAchievement: Achievement = {
    ...existing,
    ...achievementData,
    id: existing.id,
    createdAt: existing.createdAt
  };

  await postJson('/api/admin/achievements', updatedAchievement);
  await syncLocalFromSupabase();
  return updatedAchievement;
};

export const removeAchievement = async (id: string) => {
  await requestVoid(`/api/admin/achievements/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await syncLocalFromSupabase();
};

export const setAdminLoggedIn = (status: boolean) => {
  if (!status) {
    void signOutAdmin();
  }
};

export const isAdminLoggedIn = (): boolean => cache.adminAuthenticated;

export const getAdminPassword = (): string => '';

export const updateAdminPassword = async (newPassword: string) => {
  await postJson('/api/admin/settings/password', { password: newPassword.trim() }, 'PUT');
  await syncLocalFromSupabase();
};

export const getAnnouncementSettings = (): { enabled: boolean; message: string } => cache.announcement;

export const updateAnnouncementSettings = async (enabled: boolean, message: string) => {
  await postJson('/api/admin/settings/announcement', { enabled, message }, 'PUT');
  await syncLocalFromSupabase();
};
