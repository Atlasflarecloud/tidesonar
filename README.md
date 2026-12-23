# TideSonar (声呐)

App Store 需求信号与竞品分析工具 / App Store Demand Signals & Competitor Analysis

TideSonar 是一个轻量级的 App Store 市场研究工具，为独立开发者和小团队提供：
- 🔍 **需求探测**：挖掘搜索建议，发现长尾关键词
- 📊 **关键词追踪**：监控应用排名变化，可视化趋势
- 🎯 **竞品分析**：搜索竞品，分析评分、更新频率和用户痛点
- 💬 **评价收集**：自动收集 2-3 星评价，识别改进机会

## 功能特性

### Web 界面（推荐）
现代化的 Web 应用，提供完整的功能和更好的用户体验：
- 多应用管理和关键词追踪
- 自动化排名更新（每天凌晨 3 点）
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
git clone <repo-url>
cd tidesonar
uv sync
```

### 启动 Web 应用
```bash
uv run python -m tidesonar.web

# 或使用 uvicorn
uv run uvicorn tidesonar.web:app --reload --port 8000
```

访问 http://localhost:8000

### 使用 CLI
```bash
# 探测搜索建议
uv run tidesonar probe "habit" --country us --az --limit 20

# 验证竞品和评价
uv run tidesonar verify "visual timer" --country us --reviews --pages 2
```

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
- 每天凌晨 3 点自动更新所有活跃关键词排名
- SQLite 数据库存储历史数据

## 数据说明

### 缓存机制
- HTTP 响应缓存：`.cache/tidesonar/`，24 小时有效
- 数据库：`.cache/tidesonar/tidesonar.db`（仅 Web 模式）

### 速率限制
- 请求间隔 ≥1 秒，避免触发 Apple 速率限制
- 深度探测和大量关键词追踪需要时间

### 数据来源
- Apple 公开 API（iTunes Search API、搜索建议 API）
- 排名基于搜索结果顺序，不完全等同于 App Store 实际排名

### 支持的市场
- 🇺🇸 美国 (us)
- 🇨🇳 中国 (cn)
- 🇬🇧 英国 (gb)
- 🇯🇵 日本 (jp)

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
- Jinja2 - 服务端模板
- SQLAlchemy - ORM
- APScheduler - 定时任务
- TailwindCSS - 样式框架
- Alpine.js - 轻量交互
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

## Web 工作台升级

Web 首页已调整为轻量 ASO 研究工作台，包含真实数据库统计、应用追踪、关键词研究和竞品评价入口。关键词研究结果可直接加入已追踪 App。竞品结果支持继续从名称展开搜索建议，并可加入追踪列表。

当前数据来自 Apple 公开搜索与评价接口。关键词建议频次是相对需求线索，不代表实际搜索量。排名只反映公开搜索结果中的位置。Apple Ads 提供的 popularity / difficulty、90+ 商店覆盖和 DeepL 翻译依赖额外服务或凭据，当前版本不会模拟这些数据。现有关键词与排名功能支持美国、中国、英国、日本四个 storefront。
