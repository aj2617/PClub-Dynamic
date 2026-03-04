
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

const SOLVE_STATS_CACHE_KEY = 'cf_solve_stats_cache_v1';
const SOLVE_STATS_CACHE_TTL_MS = 30 * 60 * 1000;
const CF_STATUS_REQUEST_GAP_MS = 450;
const CF_STATUS_RETRY_DELAY_MS = 1500;

type SolveCacheEntry = {
  ts: number;
  totalSolved: number;
  solvedLast7Days: number;
};

const readSolveCache = (): Record<string, SolveCacheEntry> => {
  try {
    const raw = localStorage.getItem(SOLVE_STATS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SolveCacheEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeSolveCache = (cache: Record<string, SolveCacheEntry>) => {
  try {
    localStorage.setItem(SOLVE_STATS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors
  }
};

const getCachedSolveStats = (handle: string): CFSolveStats | null => {
  const key = handle.trim().toLowerCase();
  if (!key) return null;
  const cache = readSolveCache();
  const entry = cache[key];
  if (!entry) return null;
  if (Date.now() - entry.ts > SOLVE_STATS_CACHE_TTL_MS) return null;
  return {
    handle,
    totalSolved: entry.totalSolved,
    solvedLast7Days: entry.solvedLast7Days
  };
};

const setCachedSolveStats = (stats: CFSolveStats) => {
  const key = stats.handle.trim().toLowerCase();
  if (!key) return;
  const cache = readSolveCache();
  cache[key] = {
    ts: Date.now(),
    totalSolved: stats.totalSolved,
    solvedLast7Days: stats.solvedLast7Days
  };
  writeSolveCache(cache);
};

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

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

export const fetchCFSolveStats = async (handle: string): Promise<CFSolveStats | null> => {
  const normalized = handle.trim();
  if (!normalized) return null;
  try {
    const request = async (attempt: number): Promise<Response | null> => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`${CF_PROXY_BASE}/user.status?handle=${encodeURIComponent(normalized)}`, {
          cache: 'no-store',
          signal: controller.signal
        });

        if (response.status === 429 && attempt < 2) {
          await sleep(CF_STATUS_RETRY_DELAY_MS * (attempt + 1));
          return request(attempt + 1);
        }
        return response;
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    const response = await request(0);
    if (!response) return getCachedSolveStats(normalized);

    const data = await response.json();
    if (data.status !== 'OK' || !Array.isArray(data.result)) {
      return getCachedSolveStats(normalized);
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

    const stats: CFSolveStats = {
      handle: normalized,
      totalSolved: solvedAll.size,
      solvedLast7Days: solvedLast7.size
    };
    setCachedSolveStats(stats);
    return stats;
  } catch (error) {
    console.error(`CF solve stats fetch failed for ${normalized}:`, error);
    return getCachedSolveStats(normalized);
  }
};

export const fetchMultipleCFSolveStats = async (handles: string[]): Promise<CFSolveStats[]> => {
  if (handles.length === 0) return [];
  const uniqueHandles = [...new Set(handles.map((h) => h.trim()).filter(Boolean))];
  const results: CFSolveStats[] = [];
  const handlesToFetch: string[] = [];

  for (const handle of uniqueHandles) {
    const cached = getCachedSolveStats(handle);
    if (cached) {
      results.push(cached);
    } else {
      handlesToFetch.push(handle);
    }
  }

  for (let i = 0; i < handlesToFetch.length; i += 1) {
    const stats = await fetchCFSolveStats(handlesToFetch[i]);
    if (stats) results.push(stats);
    if (i < handlesToFetch.length - 1) {
      await sleep(CF_STATUS_REQUEST_GAP_MS);
    }
  }

  return results;
};

const RATING_HISTORY_CACHE_KEY = 'cf_rating_history_cache_v1';
const RATING_HISTORY_TTL_MS = 60 * 60 * 1000;

type RatingHistoryEntry = {
  ts: number;
  points: number[];
};

const readRatingHistoryCache = (): Record<string, RatingHistoryEntry> => {
  try {
    const raw = localStorage.getItem(RATING_HISTORY_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RatingHistoryEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeRatingHistoryCache = (cache: Record<string, RatingHistoryEntry>) => {
  try {
    localStorage.setItem(RATING_HISTORY_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors
  }
};

const getCachedRatingHistory = (handle: string): number[] | null => {
  const key = handle.trim().toLowerCase();
  if (!key) return null;
  const cache = readRatingHistoryCache();
  const entry = cache[key];
  if (!entry) return null;
  if (Date.now() - entry.ts > RATING_HISTORY_TTL_MS) return null;
  return entry.points;
};

const setCachedRatingHistory = (handle: string, points: number[]) => {
  const key = handle.trim().toLowerCase();
  if (!key) return;
  const cache = readRatingHistoryCache();
  cache[key] = { ts: Date.now(), points };
  writeRatingHistoryCache(cache);
};

export const fetchCFRatingHistory = async (handle: string): Promise<number[]> => {
  const normalized = handle.trim();
  if (!normalized) return [];

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    const response = await fetch(`${CF_PROXY_BASE}/user.rating?handle=${encodeURIComponent(normalized)}`, {
      cache: 'no-store',
      signal: controller.signal
    });
    window.clearTimeout(timeoutId);
    const data = await response.json();
    if (data.status !== 'OK' || !Array.isArray(data.result)) {
      return getCachedRatingHistory(normalized) || [];
    }

    const points = data.result
      .map((item: { newRating?: number }) => Number(item.newRating || 0))
      .filter((n: number) => Number.isFinite(n) && n > 0);

    if (points.length > 0) {
      setCachedRatingHistory(normalized, points);
      return points;
    }

    return getCachedRatingHistory(normalized) || [];
  } catch (error) {
    console.error(`CF rating history fetch failed for ${normalized}:`, error);
    return getCachedRatingHistory(normalized) || [];
  }
};

export interface VJudgeStandingsRow {
  rank: number;
  handle: string;
  solved: number;
  penalty: number;
}

const VJUDGE_RANK_CACHE_KEY = 'vjudge_rank_cache_v1';
const VJUDGE_RANK_CACHE_TTL_MS = 10 * 60 * 1000;

type VJudgeRankCacheEntry = {
  ts: number;
  rows: VJudgeStandingsRow[];
};

const parseVJudgeContestId = (contestLink: string): string | null => {
  const match = contestLink.match(/contest\/(\d+)/i);
  return match?.[1] || null;
};

const readVJudgeRankCache = (): Record<string, VJudgeRankCacheEntry> => {
  try {
    const raw = localStorage.getItem(VJUDGE_RANK_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VJudgeRankCacheEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeVJudgeRankCache = (cache: Record<string, VJudgeRankCacheEntry>) => {
  try {
    localStorage.setItem(VJUDGE_RANK_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors
  }
};

const getCachedVJudgeRank = (contestId: string): VJudgeStandingsRow[] | null => {
  const cache = readVJudgeRankCache();
  const entry = cache[contestId];
  if (!entry) return null;
  if (Date.now() - entry.ts > VJUDGE_RANK_CACHE_TTL_MS) return null;
  return entry.rows;
};

const setCachedVJudgeRank = (contestId: string, rows: VJudgeStandingsRow[]) => {
  const cache = readVJudgeRankCache();
  cache[contestId] = { ts: Date.now(), rows };
  writeVJudgeRankCache(cache);
};

const toNumber = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const parseVJudgeRows = (
  payload: unknown,
  allowedHandles: Set<string>
): VJudgeStandingsRow[] => {
  const normalize = (h: string) => h.trim().toLowerCase();
  const isObjectRecord = (value: unknown): value is Record<string, unknown> =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value);

  const buildFromContestPayload = (source: Record<string, unknown>): VJudgeStandingsRow[] => {
    if (!isObjectRecord(source.participants) || !Array.isArray(source.submissions)) return [];

    const participants = source.participants as Record<string, unknown>;
    const submissionsRaw = source.submissions as unknown[];
    const byId = new Map<string, { handle: string; solved: number; penalty: number; perProblem: Map<number, { wrong: number; solved: boolean }> }>();

    for (const [id, value] of Object.entries(participants)) {
      let handle = id;
      if (Array.isArray(value)) {
        handle = String(value[0] || value[1] || id).trim();
      } else if (isObjectRecord(value)) {
        handle = String(value.username || value.handle || value.userName || id).trim();
      }
      if (!handle) continue;

      const normalized = normalize(handle);
      if (allowedHandles.size > 0 && !allowedHandles.has(normalized)) continue;

      byId.set(id, {
        handle,
        solved: 0,
        penalty: 0,
        perProblem: new Map()
      });
    }

    const submissions = submissionsRaw
      .filter((s): s is unknown[] => Array.isArray(s) && s.length >= 4)
      .map((s) => ({
        participantId: String(s[0]),
        problemId: Number(s[1]),
        resultCode: Number(s[2]),
        submitTime: Number(s[3])
      }))
      .filter((s) =>
        byId.has(s.participantId) &&
        Number.isFinite(s.problemId) &&
        Number.isFinite(s.resultCode) &&
        Number.isFinite(s.submitTime)
      )
      .sort((a, b) => a.submitTime - b.submitTime);

    for (const sub of submissions) {
      const participant = byId.get(sub.participantId);
      if (!participant) continue;

      const problem = participant.perProblem.get(sub.problemId) || { wrong: 0, solved: false };
      if (problem.solved) continue;

      // VJudge rank payload uses 0 for AC, non-zero for non-AC.
      if (sub.resultCode === 0) {
        problem.solved = true;
        participant.solved += 1;
        participant.penalty += Math.max(0, sub.submitTime) + problem.wrong * 20 * 60;
      } else {
        problem.wrong += 1;
      }

      participant.perProblem.set(sub.problemId, problem);
    }

    const rows = [...byId.values()].map((p) => ({
      rank: 0,
      handle: p.handle,
      solved: p.solved,
      penalty: p.penalty
    }));

    rows.sort((a, b) => (b.solved - a.solved) || (a.penalty - b.penalty) || a.handle.localeCompare(b.handle));

    let prev: VJudgeStandingsRow | null = null;
    for (let i = 0; i < rows.length; i += 1) {
      if (
        prev &&
        prev.solved === rows[i].solved &&
        prev.penalty === rows[i].penalty
      ) {
        rows[i].rank = prev.rank;
      } else {
        rows[i].rank = i + 1;
      }
      prev = rows[i];
    }

    return rows;
  };

  const ensureObject = (value: unknown): unknown => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  };
  const resolveHandle = (value: unknown): string => {
    if (typeof value === 'string') return value.trim();
    if (!value || typeof value !== 'object') return '';
    const obj = value as Record<string, unknown>;
    return String(
      obj.username ??
      obj.userName ??
      obj.handle ??
      obj.nickname ??
      obj.name ??
      obj.uid ??
      ''
    ).trim();
  };

  const source = ensureObject(payload) as Record<string, unknown>;
  const rowsFromContestPayload = buildFromContestPayload(source);
  if (rowsFromContestPayload.length > 0) {
    return rowsFromContestPayload;
  }

  const dataNode = ensureObject(source?.data) as Record<string, unknown> | unknown[] | undefined;
  const resultNode = ensureObject(source?.result) as Record<string, unknown> | unknown[] | undefined;

  const maybeRows =
    (source as { rows?: unknown[] })?.rows ||
    (dataNode as { rows?: unknown[] })?.rows ||
    (resultNode as { rows?: unknown[] })?.rows ||
    (source as { aaData?: unknown[] })?.aaData ||
    (dataNode as { aaData?: unknown[] })?.aaData ||
    (source as { ranklist?: unknown[] })?.ranklist ||
    (source as { rankList?: unknown[] })?.rankList ||
    (dataNode as { ranklist?: unknown[] })?.ranklist ||
    (dataNode as { rankList?: unknown[] })?.rankList ||
    (resultNode as { ranklist?: unknown[] })?.ranklist ||
    (resultNode as { rankList?: unknown[] })?.rankList ||
    (Array.isArray(dataNode) ? dataNode : undefined) ||
    (Array.isArray(resultNode) ? resultNode : undefined) ||
    (Array.isArray(source?.data) ? (source.data as unknown[]) : undefined) ||
    [];

  if (!Array.isArray(maybeRows)) return [];

  const parsed: VJudgeStandingsRow[] = [];

  for (const row of maybeRows) {
    if (!row || typeof row !== 'object') continue;

    let handleRaw = '';
    let rank = 0;
    let solved = 0;
    let penalty = 0;

    if (Array.isArray(row)) {
      handleRaw = resolveHandle(row[1] ?? row[0]);
      rank = toNumber(row[0]);
      solved = toNumber(row[2] ?? row[3] ?? row[4]);
      penalty = toNumber(row[3] ?? row[4] ?? row[5]);

      if (!rank || !solved || !penalty) {
        const numericValues = row
          .map((v) => toNumber(v))
          .filter((n) => Number.isFinite(n) && n > 0);
        if (!rank && numericValues.length > 0) rank = numericValues[0];
        if (!solved && numericValues.length > 1) solved = numericValues[1];
        if (!penalty && numericValues.length > 2) penalty = numericValues[2];
      }
    } else {
      const obj = row as Record<string, unknown>;
      handleRaw = resolveHandle(
        obj.username ??
        obj.userName ??
        obj.handle ??
        obj.nickname ??
        obj.member ??
        obj.user ??
        obj.participant ??
        obj.name
      );
      rank = toNumber(obj.rank ?? obj.rk ?? obj.place);
      solved = toNumber(obj.solved ?? obj.ac ?? obj.accepted ?? obj.solvedCount ?? obj.acCount);
      penalty = toNumber(obj.penalty ?? obj.time ?? obj.timeUsed ?? obj.penaltyTime);
    }

    if (!handleRaw) continue;

    const normalized = normalize(handleRaw);
    if (allowedHandles.size > 0 && !allowedHandles.has(normalized)) continue;

    parsed.push({
      rank,
      handle: handleRaw,
      solved,
      penalty
    });
  }

  return parsed
    .filter((r) => r.handle)
    .sort((a, b) => (a.rank - b.rank) || (b.solved - a.solved) || (a.penalty - b.penalty))
    .map((r, idx) => ({ ...r, rank: r.rank > 0 ? r.rank : idx + 1 }));
};

const parseVJudgeRowsFromHtml = (
  html: string,
  allowedHandles: Set<string>
): VJudgeStandingsRow[] => {
  const rows: VJudgeStandingsRow[] = [];
  const normalize = (h: string) => h.trim().toLowerCase();

  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(html)) !== null) {
    const rowHtml = rowMatch[1];
    const handleMatch =
      rowHtml.match(/\/user\/([A-Za-z0-9_.-]+)/i) ||
      rowHtml.match(/>([A-Za-z0-9_.-]{2,})<\/a>/i);
    if (!handleMatch) continue;

    const handle = handleMatch[1];
    if (!handle) continue;
    const normalized = normalize(handle);
    if (allowedHandles.size > 0 && !allowedHandles.has(normalized)) continue;

    const numbers = [...rowHtml.matchAll(/>(\d+)</g)].map((m) => Number(m[1]));
    if (numbers.length < 2) continue;

    const rank = Number.isFinite(numbers[0]) ? numbers[0] : rows.length + 1;
    const solved = Number.isFinite(numbers[1]) ? numbers[1] : 0;
    const penalty = Number.isFinite(numbers[2]) ? numbers[2] : 0;

    rows.push({ rank, handle, solved, penalty });
  }

  return rows
    .sort((a, b) => (a.rank - b.rank) || (b.solved - a.solved) || (a.penalty - b.penalty))
    .map((r, idx) => ({ ...r, rank: r.rank > 0 ? r.rank : idx + 1 }));
};

export const fetchVJudgeContestStandings = async (
  contestLink: string,
  handles: string[]
): Promise<VJudgeStandingsRow[]> => {
  const contestId = parseVJudgeContestId(contestLink);
  if (!contestId) return [];

  const allowedHandles = new Set(handles.map((h) => h.trim().toLowerCase()).filter(Boolean));
  const endpoints: Array<{
    url: string;
    init?: RequestInit;
  }> = [
    {
      url: `${VJUDGE_PROXY_BASE}/contest/rank/single/${contestId}`,
      init: {
        headers: {
          Accept: 'application/json, text/plain, */*'
        }
      }
    },
    {
      url: `${VJUDGE_PROXY_BASE}/contest/rank/single/${contestId}?start=0&length=500&onlyMain=1`,
      init: {
        headers: {
          Accept: 'application/json, text/plain, */*'
        }
      }
    },
    {
      url: `${VJUDGE_PROXY_BASE}/contest/rank/single/${contestId}?draw=1&start=0&length=500`,
      init: {
        headers: {
          Accept: 'application/json, text/plain, */*'
        }
      }
    },
    {
      url: `${VJUDGE_PROXY_BASE}/contest/rank/single?contestId=${contestId}&draw=1&start=0&length=500`,
      init: {
        headers: {
          Accept: 'application/json, text/plain, */*'
        }
      }
    },
    {
      url: `${VJUDGE_PROXY_BASE}/contest/rank/single/${contestId}`,
      init: {
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: new URLSearchParams({
          draw: '1',
          start: '0',
          length: '500',
          onlyMain: '1'
        }).toString()
      }
    },
    {
      url: `${VJUDGE_PROXY_BASE}/contest/rank/single/${contestId}`,
      init: {
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: new URLSearchParams({
          draw: '1',
          start: '0',
          length: '500',
          showUnofficial: 'true'
        }).toString()
      }
    }
  ];

  const tryParseJson = (raw: string): unknown | null => {
    const cleaned = raw.replace(/^\)\]\}',?\s*/, '').trim();
    if (!cleaned) return null;
    try {
      return JSON.parse(cleaned) as unknown;
    } catch {
      return null;
    }
  };

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint.url, {
        cache: 'no-store',
        credentials: 'omit',
        ...(endpoint.init || {})
      });
      if (!response.ok) continue;
      const raw = await response.text();
      let rows: VJudgeStandingsRow[] = [];
      const json = tryParseJson(raw);
      rows = json ? parseVJudgeRows(json, allowedHandles) : parseVJudgeRowsFromHtml(raw, allowedHandles);

      if (rows.length > 0) {
        setCachedVJudgeRank(contestId, rows);
        return rows;
      }
    } catch (error) {
      console.error(`Failed to fetch VJudge standings for contest ${contestId}:`, error);
    }
  }

  return getCachedVJudgeRank(contestId) || [];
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
