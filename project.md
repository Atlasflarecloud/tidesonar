# TideSonar 项目分析 / Project Analysis

## 项目概述 / Overview

**TideSonar (声呐)** 是一个轻量级的 App Store 需求信号探测与竞品分析命令行工具。该项目专为小团队设计，通过收集 App Store 搜索建议、竞品元数据和用户评价，帮助开发者快速了解市场需求和竞争态势。

### 核心定位
- **需求探测**：通过 Apple 搜索建议 API 探测长尾关键词和用户搜索意图
- **竞品分析**：扫描指定关键词下的竞品应用，提取关键指标
- **用户反馈**：收集 2-3 星中差评，发现用户痛点和改进机会
- **信号导向**：提供原始数据和启发式信号，解读权留给用户

---

## 技术架构 / Technical Architecture

### 技术栈
- **语言**：Python 3.11+
- **依赖管理**：uv (现代 Python 包管理器)
- **核心库**：
  - `httpx` - 异步 HTTP 客户端
  - `typer` - CLI 框架
  - `rich` - 终端富文本输出
- **测试**：pytest + pytest-asyncio

### 项目结构
```
tidesonar/
├── src/tidesonar/
│   ├── core/                 # 核心业务逻辑
│   │   ├── client.py        # HTTP 客户端与缓存层
│   │   ├── hints.py         # 搜索建议探测
│   │   ├── search.py        # iTunes 应用搜索
│   │   └── reviews.py       # 用户评价抓取
│   ├── output/              # 输出与报告
│   │   └── reporter.py      # Rich 表格与 Markdown 生成
│   └── main.py              # CLI 入口
├── tests/                   # 单元测试
├── reports/                 # 生成的报告文件
└── .cache/tidesonar/       # HTTP 响应缓存
```

### 代码量
- 总代码行数：约 **442 行** Python 代码（不含空行和注释）
- 高度精简，单一职责原则

---

## 核心功能 / Core Features

### 1. 搜索建议探测 (`probe`)
**命令**：`tidesonar probe <seed> --country <code> [--az] [--depth N] [--limit N]`

**工作原理**：
- 使用 Apple 搜索建议 API (`MZSearchHints.woa`) 获取联想词
- 支持 A-Z 后缀扩展，递归探测长尾关键词
- 统计每个关键词的出现频次和最佳排名
- 按出现次数、排名排序，输出需求信号

**技术实现**：
- XML 解析 Apple plist 响应格式
- BFS 广度优先搜索，支持 0-2 层深度
- 去重逻辑（大小写不敏感）
- 错误容错：单个查询失败不影响整体流程

**性能特点**：
- 深度 1：最多 27 次请求 (seed + 26 个 A-Z 后缀)
- 深度 2：最多 703 次请求 (seed + 27×26 组合)
- 请求间隔 ≥1 秒，避免速率限制

### 2. 竞品验证 (`verify`)
**命令**：`tidesonar verify <term> --country <code> [--reviews] [--pages N] [--limit N]`

**工作原理**：
- 调用 iTunes Search API 搜索应用
- 提取应用元数据：评分、更新日期、价格、分类
- 启发式标记：
  - **断更/可捡漏**：365 天未更新
  - **口碑崩塌/有痛点**：评分 <4.0 且评价数 >100
- 可选：抓取每个应用的近期 2-3 星评价

**评价过滤逻辑**：
- 仅收集 2-3 星评价（建设性反馈区间）
- 按时间倒序排列（mostRecent）
- 支持 1-2 页评价扫描

---

## 技术亮点 / Technical Highlights

### 1. **智能 HTTP 缓存层** ([client.py](src/tidesonar/core/client.py))
- 基于 SHA256 的请求签名缓存
- 24 小时 TTL（可配置）
- 自动创建缓存目录
- 请求速率控制（1 秒间隔）

```python
# 缓存 key = hash(url + headers)
key = hashlib.sha256(str(request.url).encode() + 
                     json.dumps(headers, sort_keys=True).encode()).hexdigest()
```

### 2. **容错的 XML/JSON 解析**
- 防御式解析：处理 API 响应不一致性
- 字段缺失自动降级为默认值
- 类型检查与异常捕获

### 3. **Rich 终端输出 + Markdown 报告**
- 终端输出：实时表格预览（限 30 条评价）
- Markdown 报告：完整数据持久化，可分享
- 文件名自动生成：`<type>-<slug>-<timestamp>.md`

### 4. **多市场支持**
支持的 App Store 区域：
- `us` - 美国 (143441)
- `cn` - 中国 (143465)
- `gb` - 英国 (143444)
- `jp` - 日本 (143462)

---

## 数据流 / Data Flow

```
用户输入 → Typer CLI 参数验证
    ↓
StoreClient 初始化 (带缓存)
    ↓
调用 Apple API (hints/search/reviews)
    ↓
解析 XML/JSON 响应 → 数据模型 (dataclass)
    ↓
业务逻辑处理 (排序/过滤/标记)
    ↓
输出层：Rich 表格 (stderr) + Markdown 报告 (文件)
```

---

## 测试覆盖 / Test Coverage

**测试文件**：[tests/test_core.py](tests/test_core.py)

覆盖范围：
- ✅ XML/JSON 解析器边界情况
- ✅ 空数据与异常响应处理
- ✅ 竞品标记逻辑（日期计算、评分阈值）
- ✅ 评价过滤（仅 2-3 星）
- ✅ `probe` 算法：排名、频次、去重
- ✅ Markdown 表格转义（管道符 `|`）
- ✅ CLI 参数解析
- ✅ 终端编码兼容性（GBK 等）

**运行测试**：
```bash
uv run pytest
```

---

## 设计决策 / Design Decisions

### 1. **为什么只收集 2-3 星评价？**
- 1 星：多为情绪宣泄，信息密度低
- 4-5 星：满意用户，改进建议少
- **2-3 星**：有使用体验但存在痛点，建设性反馈最高

### 2. **为什么限制深度最大为 2？**
- 深度 2 已经产生 700+ 请求
- 更深层次的关键词相关性急剧下降
- 网络请求成本与收益不成比例

### 3. **为什么不提供搜索量估算？**
- Apple 不公开搜索量数据
- 联想词排名不等于搜索热度
- 避免误导用户决策，只提供原始信号

### 4. **为什么用异步 HTTP？**
- 虽然请求是串行的（速率限制），但为未来并行优化预留空间
- `httpx.AsyncClient` 的上下文管理更清晰

---

## 使用场景 / Use Cases

### 1. **新产品 idea 验证**
```bash
# 探测 "habit tracker" 需求空间
uv run tidesonar probe "habit tracker" --country us --az --limit 20

# 验证竞品饱和度
uv run tidesonar verify "habit tracker" --country us --reviews --pages 2
```

### 2. **竞品痛点分析**
- 查看 2-3 星评价，提取功能缺陷和用户需求
- 识别"断更"应用，寻找市场空白

### 3. **长尾关键词挖掘**
- 使用 `--depth 2` 深度探测，发现细分市场
- 分析不同市场（us/cn/jp）的需求差异

### 4. **ASO 关键词优化**
- 了解用户搜索习惯和联想词
- 优化应用标题和副标题

---

## 局限性与注意事项 / Limitations

### 技术限制
1. **依赖 Apple 公开 API**：非官方接口，可能随时变更
2. **速率限制**：1 秒/请求，大规模扫描耗时长
3. **区域限制**：仅支持 4 个市场，不覆盖所有国家
4. **评价采样**：仅获取最新 2 页评价，不是完整历史

### 数据解释
- 联想词出现频次 ≠ 搜索量
- 启发式标记（断更/口碑崩塌）仅供参考，需人工核实
- 评价内容未翻译，保留原文

### 合规性
- 遵守 robots.txt 和速率限制
- 仅访问公开数据，不涉及用户隐私
- 建议合理使用，避免滥用

---

## 扩展方向 / Future Enhancements

### 短期优化
1. **并行评价抓取**：多个应用的评价请求可并行化
2. **增量缓存**：支持缓存失效策略，减少重复请求
3. **更多市场**：扩展 storefront 支持
4. **评价情感分析**：自动提取关键词和痛点

### 长期演进
1. **Web 版仪表盘**：可视化需求趋势
2. **定时监控**：Cron 定期扫描竞品变化
3. **多平台支持**：Google Play、小程序商店
4. **AI 辅助分析**：LLM 总结评价和需求洞察

---

## 开发者指南 / Developer Guide

### 环境设置
```bash
# 安装 uv
curl -LsSf https://astral.sh/uv/install.sh | sh

# 克隆项目
git clone <repo-url>
cd tidesonar

# 安装依赖
uv sync

# 运行测试
uv run pytest

# 使用 CLI
uv run tidesonar probe "your keyword" --country us
```

### 代码贡献
1. 遵循项目代码风格（简洁、类型提示）
2. 新增功能需添加测试用例
3. 更新 README.md 和 project.md

### 关键模块说明
- **client.py**：HTTP 基础设施，修改缓存策略在此
- **hints.py**：探测算法核心，A-Z 扩展逻辑
- **search.py**：竞品标记规则，调整阈值在 `App.flags`
- **reviews.py**：评价过滤，修改星级范围在 `parse_reviews`
- **reporter.py**：输出格式，自定义报告模板在此

---

## 总结 / Summary

TideSonar 是一个**轻量、专注、实用**的 App Store 市场研究工具：

**优势**：
- ✅ 极简实现（<500 行代码）
- ✅ 零依赖后端，纯 CLI 工具
- ✅ 智能缓存，避免重复请求
- ✅ 双语支持（中英文输出）
- ✅ 高测试覆盖率

**适用人群**：
- 独立开发者
- 小型团队产品经理
- App Store ASO 优化人员
- 创业者快速验证 idea

**核心理念**：
> 提供信号，不做判断。工具收集数据，人类做决策。

---

**项目信息**：
- 作者：Jannik
- 版本：0.1.0
- 许可证：未指定
- 最近提交：Build-TideSonar-CLI-MVP (b46ba6b)
