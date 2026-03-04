
export interface Member {
  id: string;
  name: string;
  studentId?: string;
  cfHandle: string;
  vjudgeHandle: string;
  rating: number;
  maxRating: number;
  rank: string;
  avatar: string;
  totalSolved: number;
  solvedThisWeek: number;
  department: string;
  session: string;
}

export interface ContestResult {
  rank: number;
  handle: string;
  solved: number;
  penalty: number;
  performance: string;
}

export interface WeeklyContest {
  id: string;
  title: string;
  date: string;
  results: ContestResult[];
  platform: 'VJudge' | 'Codeforces';
  contestLink?: string;
}

export interface UpcomingContest {
  id: string;
  title: string;
  startTime: string; // ISO string
  vjudgeLink: string;
  createdBy: string;
  durationMinutes: number;
}

export type AchievementPlatform = 'ICPC' | 'NCPC' | 'IUPC';

export interface Achievement {
  id: string;
  teamName: string;
  members: string;
  contest: string;
  platform: AchievementPlatform;
  position: string;
  topPercent?: number;
  totalParticipants?: number;
  year: number;
  createdAt: string; // ISO string
}

export interface CFContest {
  id: number;
  name: string;
  type: string;
  phase: 'BEFORE' | 'CODING' | 'PENDING_SYSTEM_TEST' | 'SYSTEM_TEST' | 'FINISHED';
  durationSeconds: number;
  startTimeSeconds: number;
}

export interface CFStandingsRow {
  rank: number;
  handle: string;
  solved: number;
  penalty: number;
}

export interface Activity {
  id: string;
  type: 'solved' | 'rank_up' | 'contest_participation';
  description: string;
  date: string;
  memberId: string;
}

export interface ClubEvent {
  id: string;
  title: string;
  content: string;
  contestLink: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
