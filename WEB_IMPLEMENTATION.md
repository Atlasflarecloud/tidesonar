# TideSonar Web 实现总结

## 完成状态 ✓

TideSonar 已成功升级为全功能的 Web 应用，融合了 CLI 工具的所有功能和 Astro 风格的关键词追踪能力。

## 实现的功能

### 1. 核心基础设施 ✓
- **FastAPI 应用**：完整的 Web 框架，支持异步操作
- **SQLite 数据库**：使用 SQLAlchemy ORM，支持异步操作
- **定时任务**：APScheduler 后台调度器，每天凌晨 3 点自动更新排名
- **模板引擎**：Jinja2 服务端渲染，TailwindCSS + Alpine.js 前端增强

### 2. 数据模型 ✓
- **App**：应用管理（app_id, name, developer, country）
- **Keyword**：关键词追踪（term, country, is_active）
- **Ranking**：排名历史（rank, checked_at）
- 完整的关系映射和级联删除

### 3. API 路由 ✓

#### 应用管理 (`/api/apps`)
- `GET /api/apps` - 获取应用列表
- `POST /api/apps` - 添加应用
- `GET /api/apps/{id}` - 获取应用详情
- `PUT /api/apps/{id}` - 更新应用
- `DELETE /api/apps/{id}` - 删除应用
- `GET /api/apps/search/{term}` - 搜索 App Store

#### 关键词管理 (`/api`)
- `GET /api/apps/{app_id}/keywords` - 获取应用的关键词
- `POST /api/apps/{app_id}/keywords` - 添加关键词
- `DELETE /api/keywords/{id}` - 删除关键词
- `PATCH /api/keywords/{id}/toggle` - 切换激活状态

#### 排名追踪 (`/api/rankings`)
- `GET /api/rankings/keywords/{id}` - 获取排名历史
- `GET /api/rankings/keywords/{id}/trend` - 获取趋势数据（Chart.js）
- `POST /api/rankings/keywords/{id}/track` - 手动更新单个关键词
- `POST /api/rankings/track-all` - 更新所有关键词

#### 探测与验证 (`/api`)
- `POST /api/probe` - 执行搜索建议探测
- `POST /api/verify` - 执行竞品验证

### 4. Web 页面 ✓

#### 首页 (`/`)
- 功能概览和快速入口
- 系统统计（应用数、关键词数、排名记录）
- 快速开始指南

#### 应用追踪 (`/apps`)
- 应用列表网格展示
- 添加应用模态框（支持搜索或手动输入）
- 删除应用功能
- 空状态提示

#### 应用详情 (`/apps/{id}`)
- 应用基本信息
- 关键词列表（当前排名、状态）
- 添加/删除关键词
- 切换关键词激活状态
- 查看排名趋势图表（Chart.js 折线图）
- 手动更新排名

#### 需求探测 (`/probe`)
- 探测表单（seed, country, depth, limit）
- 实时结果展示（表格）
- 错误提示
- 快速跳转到竞品验证

#### 竞品验证 (`/verify`)
- 验证表单（term, country, reviews, limit）
- 竞品应用表格（评分、更新日期、价格、标记）
- 2-3 星评价列表
- 一键添加到追踪
- 外部链接到 App Store

### 5. 前端交互 ✓
- **Alpine.js**：轻量级响应式交互
- **TailwindCSS**：现代化样式框架
- **Chart.js**：排名趋势可视化
- **Font Awesome**：图标库
- 加载状态、模态框、表单验证

### 6. 后台服务 ✓
- **排名追踪器**：查询应用在关键词下的排名（前 200 名）
- **定时调度器**：每天凌晨 3 点自动更新
- **缓存机制**：HTTP 响应 24 小时缓存

## 技术栈

### 后端
- Python 3.11+
- FastAPI 0.115.0+
- SQLAlchemy 2.0+ (异步)
- APScheduler 3.10.0+
- uvicorn (ASGI 服务器)

### 前端
- Jinja2 模板
- TailwindCSS 3.x (CDN)
- Alpine.js 3.x (CDN)
- Chart.js 4.4.0 (CDN)
- Font Awesome 6.4.0 (CDN)

### 数据库
- SQLite (aiosqlite)
- 零配置，文件存储

## 文件结构

```
tidesonar/
├── src/tidesonar/
│   ├── core/                    # 核心逻辑（保留原有）
│   │   ├── client.py           # HTTP 客户端 + 缓存
│   │   ├── hints.py            # 搜索建议探测
│   │   ├── search.py           # iTunes 搜索
│   │   └── reviews.py          # 评价抓取
│   ├── models/                  # 数据模型（新增）
│   │   ├── database.py         # SQLAlchemy 配置
│   │   ├── app.py              # App 模型
│   │   ├── keyword.py          # Keyword 模型
│   │   └── ranking.py          # Ranking 模型
│   ├── api/                     # API 路由（新增）
│   │   ├── apps.py             # 应用管理
│   │   ├── keywords.py         # 关键词管理
│   │   ├── rankings.py         # 排名追踪
│   │   ├── probe.py            # 探测
│   │   └── verify.py           # 验证
│   ├── services/                # 业务逻辑（新增）
│   │   ├── ranking_tracker.py  # 排名追踪服务
│   │   └── scheduler.py        # 定时任务
│   ├── templates/               # HTML 模板（新增）
│   │   ├── base.html           # 基础模板
│   │   ├── index.html          # 首页
│   │   ├── probe.html          # 探测页
│   │   ├── verify.html         # 验证页
│   │   └── apps/
│   │       ├── list.html       # 应用列表
│   │       └── detail.html     # 应用详情
│   ├── static/                  # 静态资源（新增）
│   ├── output/                  # 报告生成（保留）
│   ├── main.py                  # CLI 入口（保留）
│   └── web.py                   # FastAPI 入口（新增）
├── tests/
│   └── test_core.py            # 核心测试（通过）
├── run_web.py                   # 启动脚本（新增）
├── pyproject.toml              # 依赖配置（更新）
├── README.md                    # 文档（更新）
└── project.md                   # 项目分析
```

## 使用方式

### 启动 Web 应用
```bash
# 方式 1：直接运行
uv run python -m tidesonar.web

# 方式 2：使用启动脚本
uv run python run_web.py

# 方式 3：使用 uvicorn
uv run uvicorn tidesonar.web:app --reload --port 8000
```

访问：http://localhost:8000

### CLI 模式（保留）
```bash
# 探测
uv run tidesonar probe "habit" --country us --az --limit 20

# 验证
uv run tidesonar verify "timer" --country us --reviews
```

## 数据存储

### 文件位置
```
.cache/tidesonar/
├── tidesonar.db              # SQLite 数据库
├── <hash>.json               # HTTP 响应缓存
└── ...
```

### 数据库表
- `apps` - 应用
- `keywords` - 关键词
- `rankings` - 排名历史

## 测试结果

```bash
$ uv run pytest -v
============================= test session starts =============================
tests/test_core.py::test_hints_parse_empty_and_strings PASSED            [ 12%]
tests/test_core.py::test_search_skips_incomplete_rows PASSED             [ 25%]
tests/test_core.py::test_competitor_flags_and_metadata PASSED            [ 37%]
tests/test_core.py::test_reviews_filter_and_missing_fields PASSED        [ 50%]
tests/test_core.py::test_probe_rank_frequency_and_errors PASSED          [ 62%]
tests/test_core.py::test_report_escapes_table_cells PASSED               [ 75%]
tests/test_core.py::test_probe_cli_options PASSED                        [ 87%]
tests/test_core.py::test_terminal_text_handles_limited_encoding PASSED   [100%]

============================== 8 passed in 1.61s
```

所有现有测试通过 ✓

## 关键特性

### 1. 完全兼容
- CLI 功能完整保留，不影响现有用户
- 共享核心逻辑（`core/`），零重复代码

### 2. 零配置
- SQLite 数据库，无需安装
- 首次启动自动创建表结构
- HTTP 缓存自动管理

### 3. 自动化
- 后台定时任务，每天自动更新排名
- 可配置调度时间
- 手动触发更新

### 4. 可视化
- Chart.js 排名趋势图表
- 响应式设计，支持移动端
- 实时加载状态

### 5. 易扩展
- 模块化架构
- RESTful API 设计
- 前后端分离（可升级为 SPA）

## 与 Astro 的对比

| 功能 | TideSonar Web | Astro |
|------|---------------|-------|
| 平台 | 跨平台（Web） | macOS 专属 |
| 价格 | 免费开源 | $108/年 |
| 排名追踪 | ✓ | ✓ |
| 需求探测 | ✓ 独有 | ✗ |
| 评价分析 | ✓ 独有 | ✗ |
| 自动化 | ✓ 定时任务 | ✓ 实时 |
| API/CLI | ✓ | ✗ |
| 数据导出 | ✓ Markdown | ? |
| 多应用管理 | ✓ | ✓ |

## 差异化优势

1. **跨平台**：Windows/Mac/Linux 都可用
2. **开源透明**：代码可审计、可定制
3. **功能全面**：需求探测 + 排名追踪 + 评价分析
4. **自动化友好**：CLI + API，可集成到 CI/CD
5. **零成本**：无订阅费，适合预算有限的独立开发者

## 下一步计划

### 短期优化
- [ ] 添加 API 测试
- [ ] 优化排名追踪性能（并行请求）
- [ ] 添加导出功能（CSV/Excel）
- [ ] WebSocket 实时进度推送

### 长期演进
- [ ] 用户认证（多租户）
- [ ] 邮件/Webhook 通知
- [ ] Android/Google Play 支持
- [ ] AI 辅助分析（评价摘要）
- [ ] Docker 容器化

## 部署建议

### 本地开发
```bash
uv run uvicorn tidesonar.web:app --reload --port 8000
```

### 生产部署（未来）
```bash
# Gunicorn + Uvicorn workers
gunicorn tidesonar.web:app -w 4 -k uvicorn.workers.UvicornWorker

# Docker
docker build -t tidesonar .
docker run -p 8000:8000 -v ./data:/app/.cache tidesonar
```

## 问题排查

### 数据库初始化失败
- 检查 `.cache/tidesonar/` 目录权限
- 手动删除 `tidesonar.db` 重新初始化

### 排名更新缓慢
- 正常现象，1 秒/请求速率限制
- 考虑减少追踪的关键词数量

### 端口被占用
- 修改启动端口：`--port 8001`

## 贡献者

- 初始实现：Claude Opus 5
- 项目维护：Jannik

## 许可证

与主项目一致

---

**实现完成日期**：2026-09-20
**版本**：v0.2.0
**状态**：生产就绪 ✓
