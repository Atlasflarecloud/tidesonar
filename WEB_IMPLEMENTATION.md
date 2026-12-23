# TideSonar Web 开发说明

## 运行方式

应用通过 FastAPI 提供 React 工作台与 JSON 接口。使用仓库根目录作为工作目录，运行 `uv run uvicorn tidesonar.web:app --host 127.0.0.1 --port 8000`。浏览器访问根路径、应用详情或旧工具链接时，服务会返回同一个 HTML 入口。Vite 将样式、组件和按需加载的 Chart.js 输出到 `src/tidesonar/static/ui/`。资源文件名含内容摘要以便升级时刷新浏览器缓存。

## 代码位置

| 位置 | 职责 |
| --- | --- |
| `frontend/src/main.jsx` | 应用选择、工作区、商店、批量请求与停止 |
| `frontend/src/Keywords.jsx` | 关键词表、标签、批处理、排序与显示设置 |
| `frontend/src/Details.jsx` | 关键词历史、榜单、CSV、分享与应用管理 |
| `frontend/src/Research.jsx` | 反查、提词、搜索联想和竞品评价 |
| `frontend/src/Panels.jsx` | 评分图表与评论、翻译、商店、备份和 MCP 设置 |
| `frontend/src/components/ui` | shadcn/ui 组件，许可见 `frontend/SHADCN-LICENSE` |
| `frontend/src/data.js` | 示例数据、请求、筛选、排序及评分汇总 |
| `src/tidesonar/services/market.py` | 榜单快照、反查索引、难度估算与全球评分任务 |
| `src/tidesonar/bridge.py` | TideSonar 本机 MCP 服务，默认关闭 |

## 数据边界

- 未添加应用时，示例关键词和评分由浏览器生成。主动发起搜索、推荐或采集时会调用真实服务。测试时可设置环境变量 `TIDESONAR_DB` 指向独立的 SQLite 文件。
- 商店和平台共同确定榜单。公开搜索最多请求 200 项。临时应用保存研究数据，不记录自身排名。
- 每日评分采用 UTC 日期，每区每天保留最后一次观测。跨区均分按各区评分数加权，首次观测不计入新增。近期文字评论按星级统计，样本与评分总量分开。
- 热度 CSV 需要合法来源。翻译和本地模型为可选配置，详见 README。桌面启动器无需另开 Node 服务。

## 回归检查

在 `frontend` 运行 `npm ci`、`npm test`、`npm run build`。回到仓库根目录运行 `uv run pytest -q`。提交构建产物时一并保留第三方许可。发布前分别使用空库与已有应用的测试库检查关键词、榜单、评分和工具页。
