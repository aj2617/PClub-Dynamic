
import { CFContest, CFStandingsRow } from '../types';

/**
 * IMPORTANT (Browser CORS):
 * Codeforces API does not reliably allow cross-origin requests from browsers.
 * So the app calls Codeforces via a same-origin proxy route.
 *
 * - Development (Vite): vite.config.ts proxies /api/cf -> https://codeforces.com/api
 * - Production (Netlify): netlify.toml redirects /api/cf/* -> https://codeforces.com/api/:splat (status 200)
 */

const CF_PROXY_BASE = '/api/cf';
const VJUDGE_PROXY_BASE = '/api/vjudge';

const joinHandles = (handles: string[]) =>
  handles
    .map(h => h.trim())
    .filter(Boolean)
    // Encode each handle safely but keep the ';' separator.
    .map(h => encodeURIComponent(h))
    .join(';');

export interface CFUserInfo {
  handle: string;
  rating?: number;
  maxRating?: number;
  rank?: string;
  titlePhoto: string;
}

export interface CFSolveStats {
  handle: string;
  totalSolved: number;
  solvedLast7Days: number;
}

export const fetchCFUserInfo = async (handle: string): Promise<CFUserInfo | null> => {
  try {
    const h = joinHandles([handle]);
    const response = await fetch(`${CF_PROXY_BASE}/user.info?handles=${h}`, { cache: 'no-store' });
    const data = await response.json();
    
    if (data.status === 'OK' && data.result.length > 0) {
      const user = data.result[0];
      return {
        handle: user.handle,
        rating: user.rating,
        maxRating: user.maxRating,
        rank: user.rank,
        titlePhoto: user.titlePhoto,
      };
    }
    return null;
  } catch (error) {
    console.error("Codeforces API Error:", error);
    return null;
  }
};

export const fetchMultipleCFUserInfo = async (handles: string[]): Promise<CFUserInfo[]> => {
  if (handles.length === 0) return [];
  try {
    const h = joinHandles(handles);
    const response = await fetch(`${CF_PROXY_BASE}/user.info?handles=${h}`, { cache: 'no-store' });
    const data = await response.json();
    if (data.status === 'OK') {
      return data.result.map((user: any) => ({
        handle: user.handle,
        rating: user.rating,
        maxRating: user.maxRating,
        rank: user.rank,
        titlePhoto: user.titlePhoto,
      }));
    }
    return [];
  } catch (error) {
    console.error("Codeforces API Bulk Error:", error);
    return [];
  }
};

export const fetchContestList = async (): Promise<CFContest[]> => {
  try {
    const response = await fetch(`${CF_PROXY_BASE}/contest.list?gym=false`, { cache: 'no-store' });
    const data = await response.json();
    if (data.status === 'OK') {
      return data.result;
    }
    return [];
  } catch (error) {
    console.error("Contest List Fetch Failed:", error);
    return [];
  }
};

export const fetchContestStandings = async (contestId: number, handles: string[]): Promise<CFStandingsRow[]> => {
  if (handles.length === 0) return [];
  try {
    // We only fetch for the specific handles of our club members
    const h = joinHandles(handles);
    const response = await fetch(
      `${CF_PROXY_BASE}/contest.standings?contestId=${contestId}&handles=${h}&showGhost=false`,
      { cache: 'no-store' }
    );
    const data = await response.json();
    if (data.status === 'OK') {
      return data.result.rows.map((row: any) => ({
        rank: row.rank,
        handle: row.party.members[0].handle,
        solved: row.problemResults.filter((pr: any) => pr.points > 0).length,
        penalty: row.penalty,
      }));
    }
    return [];
  } catch (error) {
    console.error("Contest Standings Fetch Failed:", error);
    return [];
  }
};

export const fetchCFSolveStats = async (handle: string): Promise<CFSolveStats> => {
  try {
    const response = await fetch(`${CF_PROXY_BASE}/user.status?handle=${encodeURIComponent(handle)}`, { cache: 'no-store' });
    const data = await response.json();
    if (data.status !== 'OK' || !Array.isArray(data.result)) {
      return { handle, totalSolved: 0, solvedLast7Days: 0 };
    }

    const submissions = data.result as Array<{
      verdict?: string;
      creationTimeSeconds?: number;
      problem?: { contestId?: number; index?: string; name?: string };
    }>;

    const nowSeconds = Math.floor(Date.now() / 1000);
    const sevenDaysAgo = nowSeconds - 7 * 24 * 60 * 60;
    const solvedAll = new Set<string>();
    const solvedLast7 = new Set<string>();

    for (const sub of submissions) {
      if (sub.verdict !== 'OK') continue;
      const problem = sub.problem;
      if (!problem) continue;

      const problemKey = `${problem.contestId ?? 'x'}-${problem.index ?? problem.name ?? 'unknown'}`;
      solvedAll.add(problemKey);

      if ((sub.creationTimeSeconds ?? 0) >= sevenDaysAgo) {
        solvedLast7.add(problemKey);
      }
    }

    return {
      handle,
      totalSolved: solvedAll.size,
      solvedLast7Days: solvedLast7.size
    };
  } catch (error) {
    console.error(`CF solve stats fetch failed for ${handle}:`, error);
    return { handle, totalSolved: 0, solvedLast7Days: 0 };
  }
};

export const fetchMultipleCFSolveStats = async (handles: string[]): Promise<CFSolveStats[]> => {
  if (handles.length === 0) return [];
  const uniqueHandles = [...new Set(handles.map((h) => h.trim()).filter(Boolean))];
  const results = await Promise.all(uniqueHandles.map((h) => fetchCFSolveStats(h)));
  return results;
};

export type VJudgeValidationResult = 'exists' | 'not_found' | 'unverifiable';

export const checkVJudgeHandleExists = async (handle: string): Promise<VJudgeValidationResult> => {
  const normalized = handle.trim();
  if (!normalized) return 'not_found';
  try {
    const response = await fetch(
      `${VJUDGE_PROXY_BASE}/user/${encodeURIComponent(normalized)}`,
      { cache: 'no-store' }
    );

    if (response.status === 404) return 'not_found';
    if (!response.ok) return 'unverifiable';

    const pageText = (await response.text()).toLowerCase();
    const h = normalized.toLowerCase();

    const notFoundMarkers = [
      'user not found',
      'no such user',
      '404',
      'not found'
    ];

    if (notFoundMarkers.some((marker) => pageText.includes(marker) && !pageText.includes(`@${h}`))) {
      return 'not_found';
    }

    if (pageText.includes(h)) return 'exists';

    const antiBotMarkers = [
      'attention required',
      'cloudflare',
      'captcha',
      'access denied',
      'forbidden'
    ];

    if (antiBotMarkers.some((marker) => pageText.includes(marker))) {
      return 'unverifiable';
    }

    return 'not_found';
  } catch (error) {
    console.error('VJudge handle validation failed:', error);
    return 'unverifiable';
  }
};
