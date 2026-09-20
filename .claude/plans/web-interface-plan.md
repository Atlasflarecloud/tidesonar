# TideSonar Web 界面实现方案

## 项目目标

将 TideSonar CLI 工具升级为 Web 应用，融合 Astro 类似的功能：
1. 保留现有的搜索建议探测 (probe) 和竞品验证 (verify) 功能
2. 新增关键词排名追踪功能（类似 Astro）
3. 提供 Web 界面展示数据和趋势
4. 支持多应用管理和历史数据追踪

## 技术选型（已确认）

- **后端**：FastAPI + Jinja2 模板（服务端渲染）
- **数据库**：SQLite（零配置，易于部署）
- **排名追踪**：APScheduler 定时后台任务
- **前端增强**：TailwindCSS + Alpine.js（轻量交互）
- **图表**：Chart.js（趋势可视化）
- **部署**：本地运行优先，uvicorn

## 架构设计

### 目录结构
```
tidesonar/
├── src/tidesonar/
│   ├── core/                    # 现有核心逻辑（保持不变）
│   │   ├── client.py
│   │   ├── hints.py
│   │   ├── search.py
│   │   └── reviews.py
│   ├── api/                     # 新增：FastAPI 路由
│   │   ├── __init__.py
│   │   ├── apps.py             # 应用管理路由
│   │   ├── keywords.py         # 关键词追踪路由
│   │   ├── probe.py            # 搜索建议探测路由
│   │   └── verify.py           # 竞品验证路由
│   ├── models/                  # 新增：数据库模型
│   │   ├── __init__.py
│   │   ├── database.py         # SQLAlchemy 配置
│   │   ├── app.py              # 应用模型
│   │   ├── keyword.py          # 关键词模型
│   │   └── ranking.py          # 排名历史模型
│   ├── services/                # 新增：业务逻辑层
│   │   ├── __init__.py
│   │   ├── ranking_tracker.py  # 排名追踪服务
│   │   └── scheduler.py        # 定时任务调度
│   ├── templates/               # 新增：Jinja2 模板
│   │   ├── base.html
│   │   ├── index.html
│   │   ├── apps/
│   │   │   ├── list.html
│   │   │   ├── detail.html
│   │   │   └── add.html
│   │   ├── keywords/
│   │   │   ├── list.html
│   │   │   └── trends.html
│   │   ├── probe.html
│   │   └── verify.html
│   ├── static/                  # 新增：静态资源
│   │   ├── css/
│   │   │   └── styles.css      # TailwindCSS 编译输出
│   │   └── js/
│   │       └── app.js          # Alpine.js 交互逻辑
│   ├── output/                  # 现有：报告生成
│   ├── main.py                  # 现有：CLI 入口（保留）
│   └── web.py                   # 新增：FastAPI 应用入口
├── tests/
│   ├── test_core.py            # 现有测试
│   └── test_api.py             # 新增：API 测试
├── pyproject.toml
└── README.md
```

## 数据库设计

### 表结构

#### 1. apps（应用管理）
```sql
CREATE TABLE apps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_id INTEGER NOT NULL UNIQUE,      -- Apple App Store ID
    name TEXT NOT NULL,
    bundle_id TEXT,
    developer TEXT,
    country TEXT NOT NULL DEFAULT 'us',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 2. keywords（关键词追踪）
```sql
CREATE TABLE keywords (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_id INTEGER NOT NULL,             -- 关联 apps.id
    term TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'us',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
    UNIQUE(app_id, term, country)
);
```

#### 3. rankings（排名历史）
```sql
CREATE TABLE rankings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    keyword_id INTEGER NOT NULL,         -- 关联 keywords.id
    rank INTEGER,                        -- 排名（NULL 表示未找到）
    checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (keyword_id) REFERENCES keywords(id) ON DELETE CASCADE
);
CREATE INDEX idx_rankings_keyword_time ON rankings(keyword_id, checked_at);
```

#### 4. probe_cache（探测缓存）
```sql
CREATE TABLE probe_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seed TEXT NOT NULL,
    country TEXT NOT NULL,
    depth INTEGER NOT NULL,
    results TEXT NOT NULL,               -- JSON 格式存储 Hint 列表
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(seed, country, depth)
);
```

#### 5. verify_cache（验证缓存）
```sql
CREATE TABLE verify_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    term TEXT NOT NULL,
    country TEXT NOT NULL,
    apps_data TEXT NOT NULL,             -- JSON 格式存储 App 列表
    reviews_data TEXT,                   -- JSON 格式存储 Review 列表
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(term, country)
);
```

## 核心功能实现

### 1. 关键词排名追踪（新增）

**工作流程**：
1. 用户添加应用（输入 App ID 或搜索应用名称）
2. 为应用添加要追踪的关键词列表
3. 后台定时任务（每天凌晨 3 点）遍历所有活跃关键词
4. 调用 iTunes Search API 搜索关键词，检查应用排名
5. 将排名数据存入 `rankings` 表
6. 前端展示排名趋势图（Chart.js 折线图）

**关键实现**：
```python
# services/ranking_tracker.py
async def track_keyword_ranking(keyword_id: int, app_id: int, term: str, country: str) -> int | None:
    """查询应用在指定关键词下的排名"""
    apps = await search_apps(client, term, country, limit=200)
    for rank, app in enumerate(apps, 1):
        if app.app_id == app_id:
            return rank
    return None  # 未进入前 200 名
```

### 2. 搜索建议探测（Web 化）

**页面路径**：`/probe`

**功能**：
- 表单输入：seed, country, depth, limit
- 点击"探测"按钮，异步请求 `/api/probe`
- 显示加载动画（探测可能需要几分钟）
- 结果展示：表格 + 导出 Markdown 报告

**优化**：
- 探测结果缓存到数据库（`probe_cache`）
- 24 小时内相同参数直接返回缓存
- WebSocket 推送进度（可选，第二阶段）

### 3. 竞品验证（Web 化）

**页面路径**：`/verify`

**功能**：
- 表单输入：term, country, reviews, pages, limit
- 显示竞品应用列表（带启发式标记）
- 可选显示 2-3 星评价原文
- 支持一键添加竞品应用到追踪列表

### 4. 应用仪表盘

**页面路径**：`/apps`

**功能**：
- 显示所有追踪的应用列表
- 每个应用显示：
  - 应用名称、开发者、App ID
  - 当前追踪的关键词数量
  - 最近更新时间
- 操作：查看详情、编辑、删除

**应用详情页**：`/apps/{app_id}`
- 应用基本信息
- 关键词列表及当前排名
- 排名趋势图（Chart.js 多折线图）
- 添加/删除关键词

## API 端点设计

### 应用管理
- `GET /api/apps` - 获取应用列表
- `POST /api/apps` - 添加应用
- `GET /api/apps/{id}` - 获取应用详情
- `PUT /api/apps/{id}` - 更新应用
- `DELETE /api/apps/{id}` - 删除应用

### 关键词管理
- `GET /api/apps/{app_id}/keywords` - 获取应用的关键词列表
- `POST /api/apps/{app_id}/keywords` - 添加关键词
- `DELETE /api/keywords/{id}` - 删除关键词
- `GET /api/keywords/{id}/rankings` - 获取排名历史

### 探测与验证
- `POST /api/probe` - 执行搜索建议探测
- `POST /api/verify` - 执行竞品验证

### 排名追踪
- `POST /api/rankings/track` - 手动触发排名更新
- `GET /api/rankings/trends` - 获取趋势数据

## 定时任务设计

使用 APScheduler 实现：

```python
# services/scheduler.py
from apscheduler.schedulers.asyncio import AsyncIOScheduler

scheduler = AsyncIOScheduler()

@scheduler.scheduled_job('cron', hour=3, minute=0)  # 每天凌晨 3 点
async def update_all_rankings():
    """更新所有活跃关键词的排名"""
    keywords = await get_active_keywords()
    for keyword in keywords:
        rank = await track_keyword_ranking(keyword.id, keyword.app_id, keyword.term, keyword.country)
        await save_ranking(keyword.id, rank)
```

## 前端设计

### 技术栈
- **TailwindCSS**：快速样式开发
- **Alpine.js**：轻量级交互（表单验证、模态框、下拉菜单）
- **Chart.js**：趋势图表
- **Iconify**：图标库

### 页面布局

**base.html**：
- 顶部导航栏：Logo、应用列表、探测、验证
- 侧边栏（可选）：快速操作
- 主内容区
- 底部：版权信息

**响应式设计**：
- 桌面端：侧边栏 + 主内容
- 移动端：折叠菜单

### 交互特性
- 表单验证：Alpine.js 实时校验
- 加载状态：骨架屏 + Loading 动画
- 错误提示：Toast 通知
- 模态框：添加应用、添加关键词

## 实现步骤

### Phase 1：基础架构（1-2 小时）
1. ✅ 添加 FastAPI、SQLAlchemy、APScheduler 依赖到 `pyproject.toml`
2. ✅ 创建数据库模型 (`models/`)
3. ✅ 创建 FastAPI 应用入口 (`web.py`)
4. ✅ 实现数据库初始化逻辑
5. ✅ 创建基础模板 (`templates/base.html`)

### Phase 2：应用与关键词管理（2-3 小时）
6. ✅ 实现应用管理 API (`api/apps.py`)
7. ✅ 实现关键词管理 API (`api/keywords.py`)
8. ✅ 创建应用列表页面 (`templates/apps/list.html`)
9. ✅ 创建应用详情页面 (`templates/apps/detail.html`)
10. ✅ 创建添加应用表单 (`templates/apps/add.html`)

### Phase 3：排名追踪服务（2-3 小时）
11. ✅ 实现排名追踪核心逻辑 (`services/ranking_tracker.py`)
12. ✅ 实现排名历史 API
13. ✅ 集成 APScheduler 定时任务 (`services/scheduler.py`)
14. ✅ 创建排名趋势页面（Chart.js 集成）

### Phase 4：探测与验证 Web 化（1-2 小时）
15. ✅ 实现探测 API (`api/probe.py`)
16. ✅ 实现验证 API (`api/verify.py`)
17. ✅ 创建探测页面 (`templates/probe.html`)
18. ✅ 创建验证页面 (`templates/verify.html`)

### Phase 5：前端美化与交互（1-2 小时）
19. ✅ 集成 TailwindCSS
20. ✅ 添加 Alpine.js 交互逻辑
21. ✅ 实现表单验证和错误提示
22. ✅ 添加 Loading 状态和骨架屏

### Phase 6：测试与文档（1 小时）
23. ✅ 编写 API 测试 (`tests/test_api.py`)
24. ✅ 更新 README.md（添加 Web 使用说明）
25. ✅ 测试完整工作流程

## 依赖更新

```toml
# pyproject.toml 新增依赖
[project]
dependencies = [
    "httpx>=0.28.1",
    "rich>=15.0.0",
    "typer>=0.27.2",
    "fastapi>=0.115.0",           # 新增
    "uvicorn[standard]>=0.32.0",  # 新增
    "jinja2>=3.1.0",              # 新增
    "sqlalchemy>=2.0.0",          # 新增
    "aiosqlite>=0.20.0",          # 新增：异步 SQLite
    "apscheduler>=3.10.0",        # 新增：定时任务
    "python-multipart>=0.0.9",    # 新增：表单处理
]
```

## 启动命令

```bash
# CLI 模式（保留）
uv run tidesonar probe "habit" --country us

# Web 模式（新增）
uv run python -m tidesonar.web

# 或者
uv run uvicorn tidesonar.web:app --reload --port 8000
```

访问 `http://localhost:8000`

## 数据迁移策略

- 现有的 `.cache/tidesonar/` HTTP 缓存继续使用
- 新增 `tidesonar.db` SQLite 数据库文件（与缓存目录同级）
- 首次启动自动创建表结构

## 兼容性保证

- CLI 功能完全保留，不影响现有用户
- Web 和 CLI 共享核心逻辑（`core/`）
- 数据库仅用于 Web 功能，CLI 不依赖数据库

## 性能考虑

1. **请求速率限制**：继续使用 `StoreClient` 的 1 秒间隔
2. **缓存策略**：
   - HTTP 缓存：24 小时（现有）
   - 探测/验证缓存：24 小时（数据库）
   - 排名数据：每天更新一次
3. **异步处理**：
   - 长时间探测操作考虑后台任务（可选 Celery 升级）
   - 当前阶段使用 FastAPI BackgroundTasks

## 安全考虑

- 无需认证（本地部署）
- 输入验证：所有 API 使用 Pydantic 模型
- SQL 注入防护：SQLAlchemy ORM
- XSS 防护：Jinja2 自动转义

## 未来扩展

- [ ] 用户认证（多租户）
- [ ] WebSocket 实时进度推送
- [ ] 导出功能（CSV、Excel）
- [ ] 邮件/Webhook 通知（排名变化）
- [ ] Android/Google Play 支持
- [ ] AI 辅助分析（评价摘要、关键词推荐）

## 风险与挑战

1. **排名准确性**：iTunes Search API 结果顺序不完全等于 App Store 搜索排名
2. **速率限制**：大量关键词追踪可能触发 Apple 速率限制
3. **数据量增长**：`rankings` 表会随时间快速增长（考虑定期清理或归档）

## 总结

这个方案在保留 TideSonar 原有轻量、专注特性的基础上，融合了 Astro 的关键词排名追踪能力，并通过 Web 界面提供更好的用户体验。技术选型倾向简单、实用，适合独立开发者和小团队使用。
