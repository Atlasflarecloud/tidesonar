# TideSonar (声呐)

App Store 需求信号与竞品分析工具 / App Store Demand Signals & Competitor Analysis

TideSonar 是一个轻量级的 App Store 市场研究工具，为独立开发者和小团队提供：
- 🔍 **需求探测**：挖掘搜索建议，发现长尾关键词
- 📊 **关键词追踪**：监控应用排名变化，可视化趋势
- 🎯 **竞品分析**：搜索竞品，分析评分、更新频率和用户痛点
- 💬 **评价收集**：网页可筛选一至五星近期评论，CLI 默认聚焦二、三星评价

## 功能特性

### Web 界面（推荐）
在浏览器内管理本机 SQLite 数据。
- 多应用管理和关键词追踪
- 定时排名、全球评分更新，更新时间可配置
- 交互式趋势图表（Chart.js）
- 一站式需求探测和竞品验证

### CLI 模式
快速、轻量的命令行工具，适合自动化和脚本集成。

## 快速开始

### 环境要求
- Python 3.11+
- [uv](https://docs.astral.sh/uv/) 包管理器

### 安装
```bash
git clone https://github.com/Atlasflarecloud/tidesonar.git
cd tidesonar
uv sync
```

### 启动 Web 应用
```bash
uv run python -m tidesonar.web

# 或使用 uvicorn
uv run uvicorn tidesonar.web:app --reload --port 8000
```

访问 http://127.0.0.1:8000 。编译产物随项目分发，日常启动只需要 Python 服务。

### 前端开发

使用 Node.js 22.12+ 或 24，在仓库根目录执行以下命令。构建后将 `src/tidesonar/static/ui` 与源码一起提交。图表、字体样式和组件脚本由本机提供。

```bash
cd frontend
npm ci
npm test
npm run build
cd ..
uv run pytest -q
```

界面结构和验证步骤见 [Web 开发说明](WEB_IMPLEMENTATION.md)。

### 使用 CLI
```bash
# 探测搜索建议
uv run tidesonar probe "habit" --country us --az --limit 20

# 验证竞品和评价
uv run tidesonar verify "visual timer" --country us --reviews --pages 2
```

## 声呐 0.4 使用流程

本地工作台使用 React 19、shadcn/ui 和 Tailwind CSS 4。启动后直接进入关键词表。空库会显示带「示例」标记的 Habit Flow 和模拟数据，添加第一个应用后自动切换。应用数和关键词数没有套餐配额，采集速度受网络、设备和 Apple 限流影响。

1. 打开 [添加应用](http://127.0.0.1:8000/apps?add=1)，按名称、数字 ID、App Store 链接查询，或新建临时应用。可在列表设置文件夹、拖动文件夹排序、暂停自动更新。
2. 在应用详情点「添加关键词」（Ctrl / ⌘ + K），用逗号或换行分隔，勾选多个商店。输入时大小写去重，保留重音差异。可组合标签筛选、用双引号精确搜索、设置指标上下限，拖动表头调整顺序。手动批量刷新时需保持页面打开。点击排名看历史，点击榜单反查竞品，点击词条编辑标签和备注。
3. 在「推荐与反查」粘贴竞品 ID 或链接，查看本机实测词及元数据、联想候选词。勾选后验证榜单再加入应用。可按热度、难度、排名筛选排序。临时应用不产生自身排名，可将关键词、标签和备注复制到已添加的正式应用，源记录保留。
4. 在「评分趋势」按区或全球采集。全球扫描每次尝试 175 个商店，按顺序限速请求，关闭浏览器后后台继续，服务退出则停止。缺失、失败、零评分分别处理。按 UTC 日期去重，按各区评分数加权。评分数不等于文字评论数。
5. CSV 可预览、换区、换应用，保留备注和标签名。完整迁移请通过「数据与设置」导出 JSON，在另一台机器的空库中恢复。文件含本地研究数据，注意保管。默认数据库由服务的工作目录决定，建议始终从仓库根目录启动，可用环境变量 `TIDESONAR_DB` 指定同一个绝对路径。

### 数据来源与差异

- 搜索最多请求 200 个 Apple 公开结果。未上榜和未检查分开保存。反查索引仅覆盖本机查询历史。提词取榜单标题的一至三个词的组合，Apple 公开搜索不保证提供副标题。没有接入 Astro 私有数据库、账户、订阅和原生 macOS 系统功能。
- 难度是本地估算。前十应用各按评分数的十进制对数（六位封顶）计 60 分，星级计 20 分，标题包含关键词计 20 分，总和除以 10。空榜不评分。该公式独立于 Astro。
- 热度和按分类热搜从自有或获授权的 UTF-8 CSV 载入，表头为 `keyword,store,popularity,category,source`。前 3 列必填，地区用两位代码，热度 0–100。分类使用文件里的名称或代码。未导入时留空，无 Apple Ads 实时数据源。
- 可选翻译使用服务端环境变量 `DEEPL_API_KEY`。仅在主动翻译或勾选悬停翻译时发送文本。可选 AI 扩词使用本机 Ollama，将 `TIDESONAR_OLLAMA_MODEL` 设为本地已安装且支持结构化输出的模型，重启服务。AI 候选词需单独验证。

### TideSonar 本机 MCP

左下角「数据与设置」可手动启用，也可设置 `TIDESONAR_MCP=1` 后启动。默认关闭。开启期间同机客户端可读写数据库，删除关键词需传 confirm=true。仅绑定本机，限制每分钟 60 个请求，勿转发到公网。支持 Streamable HTTP 客户端，配置示例如下。

```json
{"mcpServers":{"tidesonar":{"type":"http","url":"http://127.0.0.1:8000/mcp"}}}
```

可调用 `list_apps`、`add_app`、`get_app_keywords`、`add_keywords`、`remove_keywords`、`set_keyword_note`、`set_keyword_tag`、`manage_tag`、`get_keyword_performance`、`get_app_ratings`、`search_app_store`、`get_keyword_suggestions`、`extract_competitors_keywords` 和 `get_most_searched_keywords`。MCP 的 appId 使用 Apple 数字 ID，临时应用使用 list_apps 返回的负数标识。HTTP 管理路由 /api/apps/{id} 使用本地行号。

## CLI 命令详解

### probe - 搜索建议探测
探测 App Store 搜索建议，发现长尾关键词。

```bash
uv run tidesonar probe <seed> [OPTIONS]
```

**参数**：
- `seed`：种子关键词（必需）
- `--country`：国家代码（us/cn/gb/jp，默认 us）
- `--az`：启用 A-Z 后缀扩展
- `--depth`：扩展深度（0-2，默认 0）
- `--limit`：显示数量（默认 20）

**深度说明**：
- 深度 0：仅查询种子词
- 深度 1：种子词 + A-Z 扩展（~27 次请求）
- 深度 2：递归扩展（~700 次请求，需要几分钟）

### verify - 竞品验证
搜索竞品应用，可选收集 2-3 星评价。

```bash
uv run tidesonar verify <term> [OPTIONS]
```

**参数**：
- `term`：搜索关键词（必需）
- `--country`：国家代码（默认 us）
- `--reviews/--no-reviews`：是否收集评价
- `--limit`：应用数量（默认 15，最大 200）
- `--pages`：评价页数（1-2，默认 1）

**启发式标记**：
- **断更/可捡漏**：365 天未更新
- **口碑崩塌/有痛点**：评分 <4.0 且评价数 >100

## Web 功能

### 1. 应用追踪
- 添加要监控的应用（通过搜索或手动输入）
- 为应用添加关键词
- 查看排名历史和趋势图表
- 手动或自动更新排名

### 2. 需求探测
- Web 界面进行搜索建议探测
- 实时显示结果表格
- 支持导出和快速跳转到竞品验证

### 3. 竞品验证
- 搜索并分析竞品应用
- 查看启发式标记（断更、低评分）
- 收集 2-3 星评价，发现用户痛点
- 一键添加竞品到追踪列表

### 4. 自动化
- 后台定时任务（APScheduler）
- 默认本机时间 03:00 更新活跃关键词，04:00 采集全球评分。修改时间后需保持服务运行，暂停的应用和临时应用跳过定时任务。
- SQLite 数据库存储历史数据

## 数据说明

### 缓存机制
- 一般查询缓存位于 `.cache/tidesonar/`，24 小时有效。排名和评分刷新主动重新请求，榜单默认显示最近一次快照。
- 数据库：`.cache/tidesonar/tidesonar.db`（仅 Web 模式）

### 速率限制
- 请求间隔 ≥1 秒，避免触发 Apple 速率限制
- 深度探测和大量关键词追踪需要时间

### 数据来源
- Apple 公开 API（iTunes Search API、搜索建议 API）
- 排名基于搜索结果顺序，不完全等同于 App Store 实际排名

### 支持的市场
内置 175 个 App Store 地区的语言表，其中 115 区配置了搜索联想标识。各区应用上架情况、Apple 接口的支持及返回条数有差异。iOS、iPadOS 和 macOS 使用对应的公开软件搜索实体。visionOS 使用通用软件搜索，无法单独核实原生榜单。同一 Apple ID 只能建立一个正式应用。

语言参考 [Apple App Store localizations](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/)，商店编号参考 [app-store-scraper markets](https://github.com/facundoolano/app-store-scraper/blob/master/lib/constants.js)。

## 测试

```bash
uv run pytest
```

## 技术栈

### CLI
- Python 3.11+
- Typer - CLI 框架
- Rich - 终端输出
- httpx - HTTP 客户端

### Web
- FastAPI - Web 框架
- React 19、Vite 7 和 shadcn/ui - 组件与构建
- SQLAlchemy - ORM
- APScheduler - 定时任务
- Tailwind CSS 4 - 样式框架
- Chart.js - 图表可视化

## 使用场景

1. **新产品 idea 验证**：探测需求空间，验证市场机会
2. **ASO 优化**：追踪关键词排名，优化应用标题和描述
3. **竞品分析**：了解竞争对手，发现市场空白
4. **用户洞察**：分析中差评，识别产品痛点

## 注意事项

- 联想词出现频次 ≠ 搜索量，仅作参考信号
- 启发式标记需人工核实，不是最终判断
- 排名数据基于搜索结果，可能与实际 App Store 排名有差异
- 合理使用，遵守 Apple 服务条款

## 许可证

详见 LICENSE 文件

## 贡献

欢迎提交 Issue 和 Pull Request！
