/**
 * AI Report Generation Activity
 * T20: Generate AI-powered activity reports using qwen-plus
 */

import type {
  ActivityItemData,
  CommitData,
  IssueData,
  PullRequestData,
} from '~/temporal/interfaces';

export interface GenerateAIReportInput {
  owner: string;
  repo: string;
  activities: ActivityItemData[];
  periodStart: string;
  periodEnd: string;
}

export interface GenerateAIReportOutput {
  title: string;
  content: string; // Markdown
  summary: string;
}

// Constants
const MAX_ACTIVITIES = 50;
const DASHSCOPE_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';

/**
 * Truncates activities to prevent token overflow
 */
function truncateActivities(activities: ActivityItemData[]): ActivityItemData[] {
  if (activities.length <= MAX_ACTIVITIES) {
    return activities;
  }

  // Keep most recent activities, prioritizing PRs and issues over commits
  const prs = activities.filter((a) => a.type === 'PULL_REQUEST');
  const issues = activities.filter((a) => a.type === 'ISSUE');
  const commits = activities.filter((a) => a.type === 'COMMIT');

  const result: ActivityItemData[] = [];
  const remaining = MAX_ACTIVITIES;

  // Take all PRs first (usually most important)
  result.push(...prs.slice(0, Math.min(prs.length, Math.floor(remaining * 0.4))));

  // Then issues
  const issueLimit = Math.floor((remaining - result.length) * 0.5);
  result.push(...issues.slice(0, issueLimit));

  // Fill rest with commits
  const commitLimit = remaining - result.length;
  result.push(...commits.slice(0, commitLimit));

  return result;
}

/**
 * Formats activities for the AI prompt
 */
function formatActivitiesForPrompt(activities: ActivityItemData[]): string {
  const grouped = {
    commits: activities.filter((a) => a.type === 'COMMIT'),
    issues: activities.filter((a) => a.type === 'ISSUE'),
    pullRequests: activities.filter((a) => a.type === 'PULL_REQUEST'),
  };

  let result = '';

  if (grouped.pullRequests.length > 0) {
    result += '## Pull Requests\n';
    for (const pr of grouped.pullRequests) {
      const state = pr.state ? ` [${pr.state}]` : '';
      result += `- ${pr.title}${state} by @${pr.author} (${pr.commentCount} comments)\n`;
    }
    result += '\n';
  }

  if (grouped.issues.length > 0) {
    result += '## Issues\n';
    for (const issue of grouped.issues) {
      const state = issue.state ? ` [${issue.state}]` : '';
      result += `- ${issue.title}${state} by @${issue.author} (${issue.commentCount} comments)\n`;
    }
    result += '\n';
  }

  if (grouped.commits.length > 0) {
    result += '## Commits\n';
    for (const commit of grouped.commits) {
      result += `- ${commit.title} by @${commit.author}\n`;
    }
    result += '\n';
  }

  return result;
}

/**
 * Builds the system prompt for AI report generation
 */
function buildSystemPrompt(): string {
  return `你是一位技术文档撰写专家，负责为 GitHub 仓库生成开发者活动报告。

你的任务是分析 GitHub 活动（提交、Issue、PR）并生成清晰简洁的 Markdown 格式中文报告。

报告结构：
1. **概述**（2-3句话）：本周期关键进展的总览
2. **新功能与改进**：重要的新功能或增强
3. **Bug 修复**：已修复的重要问题
4. **值得关注的 Issue**：需要注意或正在热烈讨论的问题
5. **贡献者**：活跃贡献者的简要致谢

撰写指南：
- 简洁但信息丰富
- 关注影响和价值，而不仅仅是罗列活动
- 使用专业但易懂的技术语言
- 突出显示破坏性变更或重要更新
- 报告总字数控制在 500 字以内
- 必须使用中文输出`;
}

/**
 * Builds the user prompt for AI report generation
 */
function buildUserPrompt(input: GenerateAIReportInput, formattedActivities: string): string {
  return `请为仓库 **${input.owner}/${input.repo}** 生成活动报告。

时间范围：${input.periodStart} 至 ${input.periodEnd}

以下是该时间段的活动数据：

${formattedActivities}

请按照指定的结构生成 Markdown 格式的中文报告。如果某些部分没有内容（例如没有 Bug 修复），可以跳过该部分。`;
}

/**
 * Calls DashScope API (qwen3-max)
 */
async function callDashScopeAPI(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string
): Promise<string> {
  const response = await fetch(DASHSCOPE_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'qwen-plus',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();

    // Check for rate limiting
    if (response.status === 429) {
      throw new Error(`RATE_LIMITED: ${errorText}`);
    }

    // Check for auth errors
    if (response.status === 401 || response.status === 403) {
      throw new Error(`AUTH_ERROR: ${errorText}`);
    }

    throw new Error(`API_ERROR: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (data.error) {
    throw new Error(`API_ERROR: ${data.error.message}`);
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('API_ERROR: Empty response from API');
  }

  return content;
}

/**
 * Extracts title from Markdown content
 */
function extractTitle(content: string): string {
  // Look for first heading
  const headingMatch = content.match(/^#\s+(.+)$/m);
  if (headingMatch?.[1]) {
    return headingMatch[1];
  }

  // Fallback: first line
  const firstLine = content.split('\n')[0]?.trim();
  if (firstLine && firstLine.length < 100) {
    return firstLine.replace(/^#+\s*/, '');
  }

  return '活动报告';
}

/**
 * Extracts summary from Markdown content
 */
function extractSummary(content: string): string {
  // Look for Summary section (支持中英文)
  const summaryMatch = content.match(/##\s*(?:Summary|概述)\s*\n+([\s\S]*?)(?=\n##|\n#|$)/i);
  if (summaryMatch?.[1]) {
    return summaryMatch[1].trim().slice(0, 300);
  }

  // Fallback: first paragraph after title
  const paragraphs = content.split(/\n\n+/);
  for (const para of paragraphs) {
    const cleaned = para.replace(/^#+\s*/gm, '').trim();
    if (cleaned.length > 50 && !cleaned.startsWith('-') && !cleaned.startsWith('*')) {
      return cleaned.slice(0, 300);
    }
  }

  return '该时间段的活动摘要。';
}

/**
 * Main activity function: Generate AI Report
 */
export async function generateAIReport(
  input: GenerateAIReportInput
): Promise<GenerateAIReportOutput> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  if (!apiKey) {
    throw new Error('CONFIG_ERROR: DASHSCOPE_API_KEY not configured');
  }

  // Handle empty activities
  if (input.activities.length === 0) {
    return {
      title: `${input.owner}/${input.repo} - 无活动`,
      content: `# 活动报告：${input.owner}/${input.repo}\n\n**时间范围：** ${input.periodStart} 至 ${input.periodEnd}\n\n该时间段内没有记录到任何活动。`,
      summary: '该时间段内没有记录到任何活动。',
    };
  }

  // Truncate if needed
  const truncatedActivities = truncateActivities(input.activities);
  const formattedActivities = formatActivitiesForPrompt(truncatedActivities);

  // Build prompts
  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(input, formattedActivities);

  // Call API
  const content = await callDashScopeAPI(systemPrompt, userPrompt, apiKey);

  // Extract metadata
  const title = extractTitle(content);
  const summary = extractSummary(content);

  return {
    title: `${input.owner}/${input.repo} - ${title}`,
    content,
    summary,
  };
}

/**
 * Convert GitHub data to ActivityItemData format
 */
function convertToActivityItems(
  commits: unknown[],
  issues: unknown[],
  pullRequests: unknown[]
): ActivityItemData[] {
  const activities: ActivityItemData[] = [];

  // Convert commits
  for (const commit of commits as CommitData[]) {
    activities.push({
      type: 'COMMIT',
      externalId: commit.sha,
      title: commit.message.split('\n')[0] ?? commit.message,
      author: commit.author,
      url: commit.url,
      occurredAt: commit.date,
      commentCount: 0,
    });
  }

  // Convert issues
  for (const issue of issues as IssueData[]) {
    activities.push({
      type: 'ISSUE',
      externalId: String(issue.number),
      title: issue.title,
      author: issue.author,
      url: issue.url,
      state: issue.state,
      occurredAt: issue.createdAt,
      commentCount: 0,
      labels: issue.labels,
    });
  }

  // Convert pull requests
  for (const pr of pullRequests as PullRequestData[]) {
    activities.push({
      type: 'PULL_REQUEST',
      externalId: String(pr.number),
      title: pr.title,
      author: pr.author,
      url: pr.url,
      state: pr.state,
      occurredAt: pr.createdAt,
      commentCount: 0,
      labels: pr.labels,
    });
  }

  return activities;
}

/**
 * Analyze repository data with AI (replacement for Python analyzeRepoData)
 * This activity converts raw GitHub data and generates an AI report
 */
export async function analyzeWithAI(input: {
  owner: string;
  repo: string;
  commits: unknown[];
  issues: unknown[];
  pullRequests: unknown[];
  period: string;
}): Promise<{
  title: string;
  content: string;
  summary: string;
}> {
  const { owner, repo, commits, issues, pullRequests, period } = input;

  // Convert to ActivityItemData format
  const activities = convertToActivityItems(commits, issues, pullRequests);

  // Calculate date range based on period
  const endDate = new Date().toISOString().split('T')[0]!;
  const startDate = new Date(Date.now() - (period === 'daily' ? 1 : 7) * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0]!;

  // Generate AI report
  const result = await generateAIReport({
    owner,
    repo,
    activities,
    periodStart: startDate,
    periodEnd: endDate,
  });

  return {
    title: result.title,
    content: result.content,
    summary: result.summary,
  };
}
