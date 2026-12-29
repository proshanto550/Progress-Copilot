import type { Request } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { prisma } from '../../lib/prisma';
import { badRequest } from '../../lib/errors';

type CachedProjectPayload = {
  at: number;
  exact: boolean;
  profile: any;
  repositories: any[];
};

const projectsCache = new Map<string, CachedProjectPayload>();
const CACHE_EXACT_TTL_MS = 15 * 60 * 1000; // 15 min when core API succeeded
const CACHE_FALLBACK_TTL_MS = 2 * 60 * 1000; // 2 min when falling back to Search API

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'Progress-Copilot-App',
    Accept: 'application/vnd.github.v3+json',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export const getGitHubData = asyncHandler(async (req: Request, res) => {
  const userId = (req as any).user?.id as string;
  let username = req.query.username as string | undefined;

  if (!username) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { aiBio: true } });
    const match = user?.aiBio?.match(/github:([a-zA-Z0-9_-]+)/);
    if (match) username = match[1];
  }

  if (!username) {
    return res.json({ connected: false });
  }

  const cleanUsername = username.trim().replace(/^@/, '');
  const cacheKey = cleanUsername.toLowerCase();
  const cached = projectsCache.get(cacheKey);
  const ttl = cached?.exact ? CACHE_EXACT_TTL_MS : CACHE_FALLBACK_TTL_MS;

  if (cached && cached.repositories.length > 0 && Date.now() - cached.at < ttl) {
    return res.json({
      connected: true,
      username: cleanUsername,
      profile: cached.profile,
      repositories: cached.repositories,
    });
  }

  const headers = buildGitHubHeaders();

  let profile: any = cached?.profile ?? {
    avatarUrl: `https://github.com/${cleanUsername}.png`,
    name: cleanUsername,
    login: cleanUsername,
    bio: 'GitHub Developer',
    publicRepos: 0,
    followers: 0,
    htmlUrl: `https://github.com/${cleanUsername}`,
  };

  let repositories: any[] = [];
  let isExact = false;

  try {
    const profileRes = await fetch(`https://api.github.com/users/${encodeURIComponent(cleanUsername)}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (profileRes.ok) {
      const pData = (await profileRes.json()) as any;
      profile = {
        avatarUrl: pData.avatar_url || profile.avatarUrl,
        name: pData.name || pData.login || cleanUsername,
        login: pData.login || cleanUsername,
        bio: pData.bio || 'GitHub Developer',
        publicRepos: pData.public_repos || 0,
        followers: pData.followers || 0,
        htmlUrl: pData.html_url || `https://github.com/${cleanUsername}`,
      };
    }
  } catch {
    // Keep fallback profile
  }

  try {
    const reposRes = await fetch(
      `https://api.github.com/users/${encodeURIComponent(cleanUsername)}/repos?sort=pushed&direction=desc&per_page=20`,
      { headers, signal: AbortSignal.timeout(10000) },
    );

    if (reposRes.ok) {
      const reposData = (await reposRes.json()) as any[];
      if (Array.isArray(reposData)) {
        const list = reposData.slice(0, 20);
        // Fetch commit counts only for the top 8 recently pushed repos to conserve GitHub's 60 req/hr quota
        repositories = await Promise.all(
          list.map(async (r: any, idx: number) => {
            let commitCount = 0;
            if (idx < 8 && !r.fork) {
              try {
                const commitsRes = await fetch(
                  `https://api.github.com/repos/${encodeURIComponent(cleanUsername)}/${encodeURIComponent(r.name)}/commits?per_page=1`,
                  { headers, signal: AbortSignal.timeout(6000) },
                );
                if (commitsRes.ok) {
                  const linkHeader = commitsRes.headers.get('link') || commitsRes.headers.get('Link');
                  if (linkHeader) {
                    const match = linkHeader.match(/page=(\d+)>; rel="last"/);
                    commitCount = match?.[1] ? parseInt(match[1], 10) : 1;
                  } else {
                    const cList = (await commitsRes.json()) as any[];
                    commitCount = Array.isArray(cList) ? cList.length : 0;
                  }
                }
              } catch {
                commitCount = 0;
              }
            }

            return {
              id: r.id,
              name: r.name,
              fullName: r.full_name,
              description: r.description,
              htmlUrl: r.html_url,
              language: r.language,
              stargazersCount: r.stargazers_count,
              forksCount: r.forks_count,
              updatedAt: r.updated_at,
              commitCount,
            };
          }),
        );
        isExact = repositories.some((r) => r.commitCount > 0);
      }
    } else if (cached && cached.repositories.length > 0) {
      repositories = cached.repositories;
      isExact = cached.exact;
    } else if (reposRes.status === 403 || reposRes.status === 429) {
      // Fallback to GitHub Search API (separate rate limit bucket)
      const searchRes = await fetch(
        `https://api.github.com/search/repositories?q=user:${encodeURIComponent(cleanUsername)}+fork:false&sort=updated&order=desc&per_page=20`,
        { headers, signal: AbortSignal.timeout(10000) },
      );
      if (searchRes.ok) {
        const searchData = (await searchRes.json()) as any;
        const items: any[] = Array.isArray(searchData?.items) ? searchData.items : [];
        repositories = items.map((r: any) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name,
          description: r.description,
          htmlUrl: r.html_url,
          language: r.language,
          stargazersCount: r.stargazers_count,
          forksCount: r.forks_count,
          updatedAt: r.updated_at,
          commitCount: 0,
        }));
        if (profile.publicRepos === 0 && typeof searchData?.total_count === 'number') {
          profile.publicRepos = searchData.total_count;
        }
      }
    }
  } catch {
    repositories = cached?.repositories ?? [];
  }

  if (repositories.length > 0) {
    projectsCache.set(cacheKey, {
      at: Date.now(),
      exact: isExact,
      profile,
      repositories,
    });
  }

  return res.json({
    connected: true,
    username: cleanUsername,
    profile,
    repositories,
  });
});

export const connectGitHub = asyncHandler(async (req: Request, res) => {
  const userId = (req as any).user?.id as string;
  const { username } = req.body;
  if (!username || typeof username !== 'string') {
    throw badRequest('Username is required');
  }

  const cleanHandle = username.trim().replace(/^@/, '');
  if (!cleanHandle) {
    throw badRequest('Valid username is required');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  let aiBio = user?.aiBio || '';

  if (aiBio.includes('github:')) {
    aiBio = aiBio.replace(/github:[a-zA-Z0-9_-]+/, `github:${cleanHandle}`);
  } else {
    aiBio = (aiBio + ` github:${cleanHandle}`).trim();
  }

  await prisma.user.update({
    where: { id: userId },
    data: { aiBio },
  });

  return res.json({ ok: true, username: cleanHandle });
});
