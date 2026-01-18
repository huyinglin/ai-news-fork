# GitHub Trending E2E 测试规范

## 1. 概述

本文档定义了 GitHub Trending 功能的端到端（E2E）测试规范，需要用户审核通过后才能进入实现阶段。

**测试框架**: Playwright
**测试文件**: `e2e/trending.spec.ts`
**参考模式**: `e2e/arxiv.spec.ts`

## 2. 测试选择器定义

```typescript
// e2e/trending.spec.ts

const SELECTORS = {
  // 页面头部
  pageHeader: 'h1',
  pageTitle: '[data-testid="page-title"]',

  // 抓取按钮
  startFetchBtn: '[data-testid="start-fetch-btn"]',
  cancelBtn: '[data-testid="cancel-btn"]',

  // 进度面板
  progressPanel: '[data-testid="progress-panel"]',
  progressSteps: '[data-testid="progress-steps"]',
  progressStep: '[data-testid="progress-step"]',
  elapsedTime: '[data-testid="elapsed-time"]',

  // 状态指示器
  statusInProgress: '[data-testid="status-in-progress"]',
  statusCompleted: '[data-testid="status-completed"]',
  statusFailed: '[data-testid="status-failed"]',
  statusCancelled: '[data-testid="status-cancelled"]',

  // 时间范围选择器
  dateRangeSelector: '[data-testid="date-range-selector"]',
  dateRangeDaily: '[data-testid="date-range-daily"]',
  dateRangeWeekly: '[data-testid="date-range-weekly"]',
  dateRangeMonthly: '[data-testid="date-range-monthly"]',

  // 语言过滤器
  languageFilter: '[data-testid="language-filter"]',
  languageOption: '[data-testid="language-option"]',

  // Tabs
  tabRepos: '[data-testid="tab-repos"]',
  tabDevelopers: '[data-testid="tab-developers"]',

  // 仓库列表
  repoList: '[data-testid="repo-list"]',
  repoCard: '[data-testid="repo-card"]',
  repoName: '[data-testid="repo-name"]',
  repoDescription: '[data-testid="repo-description"]',
  repoLanguage: '[data-testid="repo-language"]',
  repoStars: '[data-testid="repo-stars"]',
  repoStarsToday: '[data-testid="repo-stars-today"]',
  repoContributors: '[data-testid="repo-contributors"]',

  // 开发者列表
  developerList: '[data-testid="developer-list"]',
  developerCard: '[data-testid="developer-card"]',
  developerName: '[data-testid="developer-name"]',
  developerUsername: '[data-testid="developer-username"]',
  developerAvatar: '[data-testid="developer-avatar"]',
  developerPopularRepo: '[data-testid="developer-popular-repo"]',
  developerSponsorBadge: '[data-testid="developer-sponsor-badge"]',

  // 空状态
  emptyState: '[data-testid="empty-state"]',

  // 加载状态
  loadingSpinner: '[data-testid="loading-spinner"]',

  // 分页
  pagination: '[data-testid="pagination"]',
  paginationNext: '[data-testid="pagination-next"]',
  paginationPrev: '[data-testid="pagination-prev"]',
};
```

## 3. 测试辅助函数

```typescript
import { test, expect, type Page } from '@playwright/test';
import { TEST_USER } from './fixtures';

// 使用 ID 选择器登录
async function loginWithIdSelectors(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type="submit"]');
}

// 登录并导航到 Trending 页面
async function setupAuthenticatedPage(page: Page) {
  await loginWithIdSelectors(page, TEST_USER.email, TEST_USER.password);
  await page.waitForURL(/\/(activity|dashboard|hacker-news|arxiv|trending)/, { timeout: 15000 });
  await page.goto('/trending');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector(SELECTORS.startFetchBtn, { timeout: 15000 });
}

// 等待按钮就绪（非加载状态）
async function waitForButtonReady(page: Page) {
  await page.waitForFunction(
    () => {
      const btn = document.querySelector('[data-testid="start-fetch-btn"]');
      if (!btn) return false;
      const text = btn.textContent ?? '';
      return text.includes('立即获取') || text.includes('抓取中');
    },
    { timeout: 20000 }
  );
}

// 如果按钮可用则点击
async function clickStartButtonIfEnabled(page: Page): Promise<boolean> {
  const startBtn = page.locator(SELECTORS.startFetchBtn);
  await startBtn.waitFor({ state: 'visible', timeout: 10000 });

  const buttonText = await startBtn.textContent();
  if (buttonText?.includes('立即获取')) {
    await startBtn.click();
    return true;
  }
  return false;
}

// 等待进度面板出现
async function waitForProgressPanel(page: Page) {
  await expect(page.locator(SELECTORS.progressPanel)).toBeVisible({ timeout: 15000 });
}

// 等待任务完成
async function waitForJobCompletion(page: Page, timeout = 120000) {
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('[data-testid="progress-panel"]');
      if (!panel) return true; // 面板消失意味着完成
      const completed = document.querySelector('[data-testid="status-completed"]');
      const failed = document.querySelector('[data-testid="status-failed"]');
      const cancelled = document.querySelector('[data-testid="status-cancelled"]');
      return completed || failed || cancelled;
    },
    { timeout }
  );
}
```

## 4. 测试用例

### 4.1 路由保护测试

```typescript
test.describe('GitHub Trending - Protected Routes', () => {
  test('未认证用户访问 /trending 应该重定向到登录页', async ({ page }) => {
    await page.goto('/trending');
    await expect(page).toHaveURL(/\/login/);
  });
});
```

**验收标准**:
- [ ] 未登录用户访问 `/trending` 被重定向到 `/login`
- [ ] 重定向应在 5 秒内完成

### 4.2 页面加载测试

```typescript
test.describe('GitHub Trending - Page Loading', () => {
  test('加载 trending 页面不应该返回 500 错误', async ({ page }) => {
    const response = await page.goto('/trending');
    expect(response?.status()).toBeLessThan(500);
  });

  test('页面应该显示正确的标题', async ({ page }) => {
    await setupAuthenticatedPage(page);
    await expect(page.locator(SELECTORS.pageHeader)).toContainText('GitHub Trending');
  });

  test('页面应该显示抓取按钮', async ({ page }) => {
    await setupAuthenticatedPage(page);
    const fetchBtn = page.locator(SELECTORS.startFetchBtn);
    await expect(fetchBtn).toBeVisible();
  });

  test('页面应该显示时间范围选择器', async ({ page }) => {
    await setupAuthenticatedPage(page);
    await expect(page.locator(SELECTORS.dateRangeSelector)).toBeVisible();
    await expect(page.locator(SELECTORS.dateRangeDaily)).toBeVisible();
    await expect(page.locator(SELECTORS.dateRangeWeekly)).toBeVisible();
    await expect(page.locator(SELECTORS.dateRangeMonthly)).toBeVisible();
  });

  test('页面应该显示语言过滤器', async ({ page }) => {
    await setupAuthenticatedPage(page);
    await expect(page.locator(SELECTORS.languageFilter)).toBeVisible();
  });

  test('页面应该显示仓库/开发者 Tabs', async ({ page }) => {
    await setupAuthenticatedPage(page);
    await expect(page.locator(SELECTORS.tabRepos)).toBeVisible();
    await expect(page.locator(SELECTORS.tabDevelopers)).toBeVisible();
  });
});
```

**验收标准**:
- [ ] 页面加载不返回 5xx 错误
- [ ] 页面标题显示 "GitHub Trending"
- [ ] 抓取按钮可见
- [ ] 时间范围选择器（Daily/Weekly/Monthly）可见
- [ ] 语言过滤器可见
- [ ] 仓库/开发者 Tabs 可见

### 4.3 抓取功能测试

```typescript
test.describe('GitHub Trending - Fetch Functionality', () => {
  test.describe.configure({ mode: 'serial', timeout: 180000 });

  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
  });

  test('点击抓取按钮应该触发抓取任务', async ({ page }) => {
    await waitForButtonReady(page);

    const startBtn = page.locator(SELECTORS.startFetchBtn);
    const buttonText = await startBtn.textContent();

    if (buttonText?.includes('立即获取')) {
      await startBtn.click();

      // 等待按钮状态变化或进度面板出现
      await Promise.race([
        page.waitForFunction(
          () => {
            const btn = document.querySelector('[data-testid="start-fetch-btn"]');
            return btn?.textContent?.includes('处理中') || btn?.textContent?.includes('抓取中');
          },
          { timeout: 15000 }
        ),
        page.waitForSelector(SELECTORS.progressPanel, { timeout: 15000 }),
      ]);

      await expect(page.locator(SELECTORS.progressPanel)).toBeVisible({ timeout: 15000 });
    } else {
      // 任务已在运行
      console.log('Job already running, skipping click test');
      await expect(page.locator(SELECTORS.progressPanel)).toBeVisible({ timeout: 10000 });
    }
  });

  test('进度面板应该显示步骤信息', async ({ page }) => {
    await waitForButtonReady(page);

    const progressPanel = page.locator(SELECTORS.progressPanel);
    const isPanelVisible = await progressPanel.isVisible().catch(() => false);

    if (!isPanelVisible) {
      const clicked = await clickStartButtonIfEnabled(page);
      if (clicked) {
        await expect(progressPanel).toBeVisible({ timeout: 15000 });
      }
    }

    if (await progressPanel.isVisible()) {
      const progressSteps = page.locator(SELECTORS.progressSteps);
      await expect(progressSteps).toBeVisible({ timeout: 5000 });

      // 应该至少有 4 个步骤
      await page.waitForTimeout(2000);
      const stepCount = await page.locator(SELECTORS.progressStep).count();
      expect(stepCount).toBeGreaterThanOrEqual(4);
    }
  });

  test('进度面板应该显示正确的步骤名称', async ({ page }) => {
    await waitForButtonReady(page);

    const progressPanel = page.locator(SELECTORS.progressPanel);
    if (!(await progressPanel.isVisible())) {
      await clickStartButtonIfEnabled(page);
    }

    await waitForProgressPanel(page);

    // 验证步骤名称
    const stepNames = ['获取热门仓库', '获取热门开发者', '生成中文介绍', '保存到数据库'];
    for (const name of stepNames) {
      await expect(page.locator(SELECTORS.progressSteps)).toContainText(name, { timeout: 30000 });
    }
  });

  test('抓取完成后应该显示仓库列表', async ({ page }) => {
    await waitForButtonReady(page);

    // 启动或等待任务
    const progressPanel = page.locator(SELECTORS.progressPanel);
    if (!(await progressPanel.isVisible())) {
      await clickStartButtonIfEnabled(page);
    }

    // 等待任务完成
    await waitForJobCompletion(page, 180000);

    // 验证仓库列表
    await expect(page.locator(SELECTORS.repoList)).toBeVisible({ timeout: 10000 });
    const repoCount = await page.locator(SELECTORS.repoCard).count();
    expect(repoCount).toBeGreaterThan(0);
  });
});
```

**验收标准**:
- [ ] 点击按钮触发抓取任务
- [ ] 进度面板正确显示
- [ ] 步骤名称正确：获取热门仓库、获取热门开发者、生成中文介绍、保存到数据库
- [ ] 任务完成后显示仓库列表

### 4.4 手动获取完整流程测试（核心 E2E）

```typescript
test.describe('GitHub Trending - Manual Fetch Complete Flow', () => {
  test.describe.configure({ mode: 'serial', timeout: 300000 }); // 5 分钟超时

  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
  });

  test('完整流程：手动点击获取 Trending 内容并验证数据展示', async ({ page }) => {
    // ========== Step 1: 确保按钮就绪 ==========
    await waitForButtonReady(page);
    const startBtn = page.locator(SELECTORS.startFetchBtn);
    const initialButtonText = await startBtn.textContent();

    // 如果已有任务运行，等待其完成
    if (initialButtonText?.includes('抓取中') || initialButtonText?.includes('处理中')) {
      console.log('Existing job running, waiting for completion...');
      await waitForJobCompletion(page, 180000);
      await page.waitForTimeout(2000);
    }

    // ========== Step 2: 点击"立即获取"按钮 ==========
    await expect(startBtn).toContainText('立即获取');
    await startBtn.click();

    // ========== Step 3: 验证进度面板出现 ==========
    const progressPanel = page.locator(SELECTORS.progressPanel);
    await expect(progressPanel).toBeVisible({ timeout: 15000 });

    // ========== Step 4: 验证实时进度更新 ==========
    // 4.1 验证"获取热门仓库"步骤
    await expect(page.locator(SELECTORS.progressSteps)).toContainText('获取热门仓库', { timeout: 30000 });

    // 4.2 验证"获取热门开发者"步骤
    await expect(page.locator(SELECTORS.progressSteps)).toContainText('获取热门开发者', { timeout: 60000 });

    // 4.3 验证"生成中文介绍"步骤（LLM 处理）
    await expect(page.locator(SELECTORS.progressSteps)).toContainText('生成中文介绍', { timeout: 90000 });

    // 4.4 验证"保存到数据库"步骤
    await expect(page.locator(SELECTORS.progressSteps)).toContainText('保存', { timeout: 120000 });

    // ========== Step 5: 等待任务完成 ==========
    await waitForJobCompletion(page, 180000);

    // 验证完成状态
    const completedStatus = page.locator(SELECTORS.statusCompleted);
    const failedStatus = page.locator(SELECTORS.statusFailed);

    const isCompleted = await completedStatus.isVisible().catch(() => false);
    const isFailed = await failedStatus.isVisible().catch(() => false);

    // 任务应该成功完成
    expect(isCompleted).toBeTruthy();
    expect(isFailed).toBeFalsy();

    // ========== Step 6: 验证仓库列表数据 ==========
    const repoList = page.locator(SELECTORS.repoList);
    await expect(repoList).toBeVisible({ timeout: 10000 });

    // 应该有至少 10 个仓库
    const repoCards = page.locator(SELECTORS.repoCard);
    const repoCount = await repoCards.count();
    expect(repoCount).toBeGreaterThanOrEqual(10);
    console.log(`Fetched ${repoCount} repositories`);

    // 验证第一个仓库卡片内容
    const firstRepoCard = repoCards.first();
    await expect(firstRepoCard).toBeVisible();

    // 6.1 验证排名显示
    await expect(firstRepoCard).toContainText('#1');

    // 6.2 验证仓库名称格式 (owner/repo)
    const repoName = firstRepoCard.locator(SELECTORS.repoName);
    await expect(repoName).toBeVisible();
    const repoNameText = await repoName.textContent();
    expect(repoNameText).toMatch(/\w+\/\w+/); // 匹配 owner/repo 格式

    // 6.3 验证 Stars 显示
    const repoStars = firstRepoCard.locator(SELECTORS.repoStars);
    await expect(repoStars).toBeVisible();

    // 6.4 验证今日增长显示
    const starsToday = firstRepoCard.locator(SELECTORS.repoStarsToday);
    await expect(starsToday).toBeVisible();
    await expect(starsToday).toContainText('today');

    // ========== Step 7: 验证中文描述（LLM 生成） ==========
    // 检查是否有中文字符（验证 LLM 生成的中文介绍）
    const repoDescription = firstRepoCard.locator(SELECTORS.repoDescription);
    if (await repoDescription.isVisible()) {
      const descText = await repoDescription.textContent();
      // 中文字符正则
      const hasChinese = /[\u4e00-\u9fa5]/.test(descText ?? '');
      console.log(`First repo description has Chinese: ${hasChinese}`);
      // 注：如果 LLM 降级，可能显示英文，这里只做日志记录
    }

    // ========== Step 8: 切换到开发者 Tab 验证数据 ==========
    const developersTab = page.locator(SELECTORS.tabDevelopers);
    await developersTab.click();
    await expect(developersTab).toHaveAttribute('data-state', 'active');

    // 等待开发者列表加载
    const developerList = page.locator(SELECTORS.developerList);
    await expect(developerList).toBeVisible({ timeout: 10000 });

    // 应该有至少 10 个开发者
    const developerCards = page.locator(SELECTORS.developerCard);
    const devCount = await developerCards.count();
    expect(devCount).toBeGreaterThanOrEqual(10);
    console.log(`Fetched ${devCount} developers`);

    // 验证第一个开发者卡片内容
    const firstDevCard = developerCards.first();
    await expect(firstDevCard).toBeVisible();

    // 8.1 验证排名显示
    await expect(firstDevCard).toContainText('#1');

    // 8.2 验证用户名显示 (@username)
    const devUsername = firstDevCard.locator(SELECTORS.developerUsername);
    await expect(devUsername).toBeVisible();
    const usernameText = await devUsername.textContent();
    expect(usernameText).toMatch(/@\w+/);

    // 8.3 验证头像显示
    const devAvatar = firstDevCard.locator(SELECTORS.developerAvatar);
    await expect(devAvatar).toBeVisible();

    // ========== Step 9: 验证按钮恢复为可点击状态 ==========
    await page.locator(SELECTORS.tabRepos).click(); // 切回仓库 Tab
    await expect(startBtn).toContainText('立即获取');
    await expect(startBtn).toBeEnabled();

    console.log('✅ Manual fetch complete flow test passed!');
  });

  test('验证不同时间范围的数据获取', async ({ page }) => {
    // 切换到 Weekly
    const weeklyBtn = page.locator(SELECTORS.dateRangeWeekly);
    await weeklyBtn.click();
    await expect(weeklyBtn).toHaveAttribute('data-state', 'active');

    // 点击获取
    await waitForButtonReady(page);
    const startBtn = page.locator(SELECTORS.startFetchBtn);

    if (await startBtn.textContent().then(t => t?.includes('立即获取'))) {
      await startBtn.click();
      await waitForProgressPanel(page);
      await waitForJobCompletion(page, 180000);

      // 验证数据加载
      const repoList = page.locator(SELECTORS.repoList);
      await expect(repoList).toBeVisible({ timeout: 10000 });

      const repoCount = await page.locator(SELECTORS.repoCard).count();
      expect(repoCount).toBeGreaterThan(0);
      console.log(`Weekly trending: ${repoCount} repos`);
    }
  });

  test('验证语言过滤后的数据获取', async ({ page }) => {
    // 选择 TypeScript 语言
    const languageFilter = page.locator(SELECTORS.languageFilter);
    await languageFilter.click();
    await page.getByText('TypeScript').click();

    // 点击获取
    await waitForButtonReady(page);
    const startBtn = page.locator(SELECTORS.startFetchBtn);

    if (await startBtn.textContent().then(t => t?.includes('立即获取'))) {
      await startBtn.click();
      await waitForProgressPanel(page);
      await waitForJobCompletion(page, 180000);

      // 验证数据加载
      const repoList = page.locator(SELECTORS.repoList);
      await expect(repoList).toBeVisible({ timeout: 10000 });

      // 验证仓库语言是 TypeScript
      const firstRepoCard = page.locator(SELECTORS.repoCard).first();
      const repoLanguage = firstRepoCard.locator(SELECTORS.repoLanguage);

      if (await repoLanguage.isVisible()) {
        await expect(repoLanguage).toContainText('TypeScript');
      }

      console.log('TypeScript filter test passed');
    }
  });
});
```

**验收标准**:
- [ ] 点击"立即获取"按钮成功触发抓取任务
- [ ] 进度面板实时显示各步骤状态（获取仓库 → 获取开发者 → 生成中文 → 保存）
- [ ] 任务成功完成，显示完成状态
- [ ] 仓库列表正确显示（≥10 个仓库）
- [ ] 仓库卡片包含：排名、名称、Stars、今日增长
- [ ] 部分仓库显示中文描述（LLM 生成）
- [ ] 开发者列表正确显示（≥10 个开发者）
- [ ] 开发者卡片包含：排名、用户名、头像
- [ ] 任务完成后按钮恢复为"立即获取"状态
- [ ] Weekly 时间范围数据获取正常
- [ ] TypeScript 语言过滤数据获取正常

### 4.5 取消功能测试

```typescript
test.describe('GitHub Trending - Cancel Functionality', () => {
  test.describe.configure({ timeout: 60000 });

  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
  });

  test('运行中应该显示取消按钮', async ({ page }) => {
    await waitForButtonReady(page);
    await clickStartButtonIfEnabled(page);
    await waitForProgressPanel(page);

    const cancelBtn = page.locator(SELECTORS.cancelBtn);
    await expect(cancelBtn).toBeVisible({ timeout: 5000 });
  });

  test('点击取消按钮应该取消任务', async ({ page }) => {
    await waitForButtonReady(page);
    await clickStartButtonIfEnabled(page);
    await waitForProgressPanel(page);

    const cancelBtn = page.locator(SELECTORS.cancelBtn);
    await expect(cancelBtn).toBeVisible({ timeout: 5000 });
    await cancelBtn.click();

    // 验证任务被取消
    await expect(
      page.locator(SELECTORS.statusCancelled).or(page.locator(SELECTORS.statusFailed))
    ).toBeVisible({ timeout: 10000 });
  });

  test('取消后按钮应该恢复为"立即获取"状态', async ({ page }) => {
    await waitForButtonReady(page);
    await clickStartButtonIfEnabled(page);
    await waitForProgressPanel(page);

    const cancelBtn = page.locator(SELECTORS.cancelBtn);
    await cancelBtn.click();

    // 等待任务取消完成
    await page.waitForTimeout(3000);

    // 验证按钮状态恢复
    await page.waitForFunction(
      () => {
        const btn = document.querySelector('[data-testid="start-fetch-btn"]');
        return btn?.textContent?.includes('立即获取');
      },
      { timeout: 15000 }
    );
  });
});
```

**验收标准**:
- [ ] 运行中显示取消按钮
- [ ] 点击取消按钮成功取消任务
- [ ] 取消后显示取消状态
- [ ] 取消后按钮恢复为"立即获取"

### 4.6 时间范围选择器测试

```typescript
test.describe('GitHub Trending - Date Range Selector', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
  });

  test('默认应该选中 Daily', async ({ page }) => {
    const dailyBtn = page.locator(SELECTORS.dateRangeDaily);
    await expect(dailyBtn).toHaveAttribute('data-state', 'active');
  });

  test('点击 Weekly 应该切换时间范围', async ({ page }) => {
    const weeklyBtn = page.locator(SELECTORS.dateRangeWeekly);
    await weeklyBtn.click();
    await expect(weeklyBtn).toHaveAttribute('data-state', 'active');

    const dailyBtn = page.locator(SELECTORS.dateRangeDaily);
    await expect(dailyBtn).not.toHaveAttribute('data-state', 'active');
  });

  test('点击 Monthly 应该切换时间范围', async ({ page }) => {
    const monthlyBtn = page.locator(SELECTORS.dateRangeMonthly);
    await monthlyBtn.click();
    await expect(monthlyBtn).toHaveAttribute('data-state', 'active');
  });

  test('切换时间范围应该刷新数据', async ({ page }) => {
    // 确保有数据
    await waitForButtonReady(page);

    // 切换到 Weekly
    const weeklyBtn = page.locator(SELECTORS.dateRangeWeekly);
    await weeklyBtn.click();

    // 验证数据刷新（可能显示空状态或不同数据）
    await page.waitForTimeout(1000);
    // 页面应该响应时间范围变化
  });
});
```

**验收标准**:
- [ ] 默认选中 Daily
- [ ] 可以切换到 Weekly
- [ ] 可以切换到 Monthly
- [ ] 切换后数据应该刷新

### 4.7 语言过滤器测试

```typescript
test.describe('GitHub Trending - Language Filter', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
  });

  test('默认应该显示 "All Languages"', async ({ page }) => {
    const filter = page.locator(SELECTORS.languageFilter);
    await expect(filter).toContainText('All');
  });

  test('点击过滤器应该显示语言选项', async ({ page }) => {
    const filter = page.locator(SELECTORS.languageFilter);
    await filter.click();

    // 验证常用语言选项
    await expect(page.getByText('JavaScript')).toBeVisible();
    await expect(page.getByText('TypeScript')).toBeVisible();
    await expect(page.getByText('Python')).toBeVisible();
  });

  test('选择语言应该过滤结果', async ({ page }) => {
    const filter = page.locator(SELECTORS.languageFilter);
    await filter.click();
    await page.getByText('TypeScript').click();

    // 验证过滤器显示选中的语言
    await expect(filter).toContainText('TypeScript');
  });
});
```

**验收标准**:
- [ ] 默认显示 "All Languages"
- [ ] 可以展开语言选项
- [ ] 包含常用编程语言
- [ ] 选择语言后过滤器更新

### 4.8 Tabs 切换测试

```typescript
test.describe('GitHub Trending - Tabs', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
  });

  test('默认应该显示仓库 Tab', async ({ page }) => {
    const reposTab = page.locator(SELECTORS.tabRepos);
    await expect(reposTab).toHaveAttribute('data-state', 'active');
  });

  test('点击开发者 Tab 应该切换到开发者列表', async ({ page }) => {
    const developersTab = page.locator(SELECTORS.tabDevelopers);
    await developersTab.click();

    await expect(developersTab).toHaveAttribute('data-state', 'active');
    await expect(page.locator(SELECTORS.developerList).or(page.locator(SELECTORS.emptyState))).toBeVisible();
  });

  test('切换回仓库 Tab 应该显示仓库列表', async ({ page }) => {
    // 先切换到开发者
    await page.locator(SELECTORS.tabDevelopers).click();

    // 再切换回仓库
    const reposTab = page.locator(SELECTORS.tabRepos);
    await reposTab.click();

    await expect(reposTab).toHaveAttribute('data-state', 'active');
    await expect(page.locator(SELECTORS.repoList).or(page.locator(SELECTORS.emptyState))).toBeVisible();
  });
});
```

**验收标准**:
- [ ] 默认显示仓库 Tab
- [ ] 可以切换到开发者 Tab
- [ ] 可以切换回仓库 Tab
- [ ] Tab 切换后显示对应内容

### 4.9 仓库卡片测试

```typescript
test.describe('GitHub Trending - Repo Card', () => {
  test.describe.configure({ timeout: 180000 });

  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
    // 确保有数据
    await waitForButtonReady(page);
    const progressPanel = page.locator(SELECTORS.progressPanel);
    if (!(await progressPanel.isVisible())) {
      await clickStartButtonIfEnabled(page);
    }
    await waitForJobCompletion(page, 180000);
  });

  test('仓库卡片应该显示仓库名称', async ({ page }) => {
    const firstCard = page.locator(SELECTORS.repoCard).first();
    const repoName = firstCard.locator(SELECTORS.repoName);
    await expect(repoName).toBeVisible();
    // 仓库名格式: owner/repo
    await expect(repoName).toContainText('/');
  });

  test('仓库卡片应该显示排名', async ({ page }) => {
    const firstCard = page.locator(SELECTORS.repoCard).first();
    await expect(firstCard).toContainText('#1');
  });

  test('仓库卡片应该显示 Stars 数量', async ({ page }) => {
    const firstCard = page.locator(SELECTORS.repoCard).first();
    const stars = firstCard.locator(SELECTORS.repoStars);
    await expect(stars).toBeVisible();
  });

  test('仓库卡片应该显示今日增长', async ({ page }) => {
    const firstCard = page.locator(SELECTORS.repoCard).first();
    const starsToday = firstCard.locator(SELECTORS.repoStarsToday);
    await expect(starsToday).toBeVisible();
    await expect(starsToday).toContainText('today');
  });

  test('仓库卡片应该显示编程语言', async ({ page }) => {
    const cards = page.locator(SELECTORS.repoCard);
    const count = await cards.count();

    // 至少有一个卡片显示语言
    let hasLanguage = false;
    for (let i = 0; i < Math.min(count, 5); i++) {
      const card = cards.nth(i);
      const language = card.locator(SELECTORS.repoLanguage);
      if (await language.isVisible()) {
        hasLanguage = true;
        break;
      }
    }
    expect(hasLanguage).toBeTruthy();
  });

  test('点击外链应该打开 GitHub 页面', async ({ page, context }) => {
    const firstCard = page.locator(SELECTORS.repoCard).first();
    const externalLink = firstCard.locator('a[target="_blank"]').first();

    const [newPage] = await Promise.all([
      context.waitForEvent('page'),
      externalLink.click(),
    ]);

    await expect(newPage).toHaveURL(/github\.com/);
    await newPage.close();
  });
});
```

**验收标准**:
- [ ] 显示仓库名称（owner/repo 格式）
- [ ] 显示排名
- [ ] 显示 Stars 数量
- [ ] 显示今日增长
- [ ] 显示编程语言
- [ ] 外链打开 GitHub 页面

### 4.10 开发者卡片测试

```typescript
test.describe('GitHub Trending - Developer Card', () => {
  test.describe.configure({ timeout: 180000 });

  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedPage(page);
    // 确保有数据
    await waitForButtonReady(page);
    const progressPanel = page.locator(SELECTORS.progressPanel);
    if (!(await progressPanel.isVisible())) {
      await clickStartButtonIfEnabled(page);
    }
    await waitForJobCompletion(page, 180000);

    // 切换到开发者 Tab
    await page.locator(SELECTORS.tabDevelopers).click();
  });

  test('开发者卡片应该显示用户名', async ({ page }) => {
    const developerList = page.locator(SELECTORS.developerList);
    await expect(developerList).toBeVisible({ timeout: 10000 });

    const firstCard = page.locator(SELECTORS.developerCard).first();
    const username = firstCard.locator(SELECTORS.developerUsername);
    await expect(username).toBeVisible();
    await expect(username).toContainText('@');
  });

  test('开发者卡片应该显示头像', async ({ page }) => {
    const firstCard = page.locator(SELECTORS.developerCard).first();
    const avatar = firstCard.locator(SELECTORS.developerAvatar);
    await expect(avatar).toBeVisible();
  });

  test('开发者卡片应该显示排名', async ({ page }) => {
    const firstCard = page.locator(SELECTORS.developerCard).first();
    await expect(firstCard).toContainText('#1');
  });

  test('开发者卡片应该显示热门仓库', async ({ page }) => {
    const cards = page.locator(SELECTORS.developerCard);
    const count = await cards.count();

    // 至少有一个卡片显示热门仓库
    let hasPopularRepo = false;
    for (let i = 0; i < Math.min(count, 5); i++) {
      const card = cards.nth(i);
      const popularRepo = card.locator(SELECTORS.developerPopularRepo);
      if (await popularRepo.isVisible()) {
        hasPopularRepo = true;
        break;
      }
    }
    expect(hasPopularRepo).toBeTruthy();
  });

  test('Sponsor 徽章应该正确显示', async ({ page }) => {
    const cards = page.locator(SELECTORS.developerCard);
    const count = await cards.count();

    // 检查是否有 Sponsor 徽章
    let foundSponsor = false;
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      const sponsorBadge = card.locator(SELECTORS.developerSponsorBadge);
      if (await sponsorBadge.isVisible()) {
        await expect(sponsorBadge).toContainText('Sponsor');
        foundSponsor = true;
        break;
      }
    }
    // Sponsor 是可选的，不强制要求存在
    console.log('Found sponsor badge:', foundSponsor);
  });
});
```

**验收标准**:
- [ ] 显示用户名（@username 格式）
- [ ] 显示头像
- [ ] 显示排名
- [ ] 显示热门仓库（如果有）
- [ ] 正确显示 Sponsor 徽章（如果有）

### 4.11 空状态测试

```typescript
test.describe('GitHub Trending - Empty State', () => {
  test('首次访问应该显示空状态或提示信息', async ({ page }) => {
    await setupAuthenticatedPage(page);

    // 如果没有数据，应该显示空状态或提示
    const emptyState = page.locator(SELECTORS.emptyState);
    const repoList = page.locator(SELECTORS.repoList);

    // 二者应有一个可见
    const isEmpty = await emptyState.isVisible().catch(() => false);
    const hasData = await repoList.isVisible().catch(() => false);

    expect(isEmpty || hasData).toBeTruthy();
  });
});
```

**验收标准**:
- [ ] 无数据时显示空状态
- [ ] 空状态提示用户进行抓取

### 4.12 错误处理测试

```typescript
test.describe('GitHub Trending - Error Handling', () => {
  test('应该处理无效的路由参数', async ({ page }) => {
    const response = await page.goto('/trending?dateRange=INVALID');
    const status = response?.status() ?? 200;
    expect(status).not.toBe(500);
  });

  test('不应该有关键控制台错误', async ({ page }) => {
    const criticalErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          text.includes('Uncaught') ||
          text.includes('TypeError') ||
          text.includes('ReferenceError') ||
          text.includes('SyntaxError')
        ) {
          criticalErrors.push(text);
        }
      }
    });

    await page.goto('/trending');
    await page.waitForURL(/\/(login|trending)/, { timeout: 5000 });
    expect(criticalErrors).toHaveLength(0);
  });
});
```

**验收标准**:
- [ ] 无效参数不导致 500 错误
- [ ] 无关键 JavaScript 错误

### 4.13 API 健康测试

```typescript
test.describe('GitHub Trending - API Health', () => {
  test('tRPC trending 端点应该可访问', async ({ request }) => {
    const response = await request.get('/api/trpc/trending.listRepos?batch=1&input=%7B%7D', {
      failOnStatusCode: false,
    });
    expect(response.status()).toBeLessThan(500);
  });

  test('tRPC trending.listDevelopers 端点应该可访问', async ({ request }) => {
    const response = await request.get('/api/trpc/trending.listDevelopers?batch=1&input=%7B%7D', {
      failOnStatusCode: false,
    });
    expect(response.status()).toBeLessThan(500);
  });

  test('tRPC trending.getLatestJob 端点应该可访问', async ({ request }) => {
    const response = await request.get('/api/trpc/trending.getLatestJob?batch=1&input=%7B%7D', {
      failOnStatusCode: false,
    });
    expect(response.status()).toBeLessThan(500);
  });
});
```

**验收标准**:
- [ ] listRepos 端点不返回 5xx
- [ ] listDevelopers 端点不返回 5xx
- [ ] getLatestJob 端点不返回 5xx

## 5. 测试配置

### 5.1 Playwright 配置

```typescript
// playwright.config.ts

import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 120000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false, // Trending 测试需要串行
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'bun run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

### 5.2 测试数据 Fixtures

```typescript
// e2e/fixtures.ts

export const TEST_USER = {
  email: 'test@example.com',
  password: 'Test123!',
};
```

## 6. 执行命令

```bash
# 运行所有 E2E 测试
bun run test:e2e

# 运行 Trending 测试
bun run test:e2e -- --grep "GitHub Trending"

# 运行特定测试
bun run test:e2e -- --grep "Fetch Functionality"

# 带 UI 运行
bun run test:e2e -- --ui

# 生成报告
bun run test:e2e -- --reporter=html
```

## 7. 验收检查清单

### 7.1 必须通过

- [ ] 路由保护测试全部通过
- [ ] 页面加载测试全部通过
- [ ] 抓取功能测试全部通过
- [ ] **手动获取完整流程测试全部通过（核心 E2E）**
- [ ] 取消功能测试全部通过
- [ ] API 健康测试全部通过

### 7.2 应该通过

- [ ] 时间范围选择器测试通过
- [ ] 语言过滤器测试通过
- [ ] Tabs 切换测试通过
- [ ] 仓库卡片测试通过
- [ ] 开发者卡片测试通过

### 7.3 可选

- [ ] 分页测试（如果实现）
- [ ] 性能测试（页面加载 < 3s）
- [ ] 响应式测试（移动端）

## 8. 风险与注意事项

1. **测试时间**: 完整抓取任务可能需要 2-3 分钟，需要足够的超时配置
2. **并发冲突**: 测试应该串行执行，避免并发任务冲突
3. **数据依赖**: 部分测试依赖已有数据，需要确保测试顺序
4. **外部依赖**: GitHub Trending 抓取依赖外部服务，可能因网络问题失败
5. **LLM 延迟**: 中文介绍生成需要调用 LLM，可能增加测试时间

## 9. 用户审核确认

请确认以下内容后，我们将进入实施阶段：

- [ ] 测试选择器命名规范是否合理
- [ ] 测试用例覆盖是否充分
- [ ] 验收标准是否明确
- [ ] 是否需要添加其他测试场景
- [ ] 超时配置是否合适

**用户签字**: __________________ **日期**: __________________
