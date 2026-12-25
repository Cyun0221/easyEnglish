# LingoLoop · 英语学习教练

一个本地运行的英语学习 bot：背单词（间隔重复）、口语角色扮演（支持浏览器语音输入与朗读）、写作/翻译/润色批改、错题本、练习复盘，全部使用你自己的 OpenCode Go 额度和本地 SQLite 存储。

## 功能

- **背单词**：AI 按主题 + CEFR 难度生成词包，SM-2 间隔重复复习（重来 / 困难 / 一般 / 简单），词库管理。
- **口语对练**：11 个场景（咖啡店、机场、酒店、旅行、餐厅、购物、工作例会、英文面试、看医生、日常闲聊、自定义场景）。每轮 AI 回复后会给出中文教练点评：语法修改、更地道的表达、新词积累，并自动收入错题本。
- **语音**：使用浏览器 Web Speech API，支持英语语音输入（麦克风按钮）和 AI 回复自动朗读 / 单条朗读，可调语速和声音。
- **复盘报告**：结束对话后生成总评、语法/词汇/流利度评分、亮点、提升点、值得记住的表达和下一步练习计划。
- **写作批改**：英文批改 / 中译英 / 润色升级，逐条解释修改原因并给出评分和 CEFR 估计。
- **错题本 & 历史记录**：自动收集被纠正的表达，可标记已掌握 / 删除；历史会话可回看复盘与完整对话。
- **设置**：昵称、等级、每日目标、模型切换、语音选项、API Key 配置。
- **面试陪练**：占位页与路线图；目前可以先用口语对练里的「英文面试」场景热身。

## 快速开始

要求：Node.js 24+（Windows / macOS / Linux），推荐使用 Chrome 或 Edge 浏览器（语音功能）。

```powershell
cd lingo-loop
npm install
npm run build
npm start
```

然后打开 <http://127.0.0.1:8787>。

首次使用打开左侧「设置」，粘贴 OpenCode Go 的 API Key（在 [OpenCode Console](https://opencode.ai/console) → API keys 获取），保存后即可使用。Key 会写入本地项目目录的 `.env` 文件（已在 `.gitignore` 中忽略）。

也可以手动复制 `.env.example` 为 `.env` 并填写 `OPENCODE_API_KEY`。

开发模式（前后端热更新）：

```powershell
npm run dev
# 打开 http://localhost:5173
```

## 配置项

`.env`：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OPENCODE_API_KEY` | 无 | OpenCode Go 的 API Key（必填） |
| `LLM_BASE_URL` | `https://opencode.ai/inference/go/openai/v1` | OpenAI 兼容接口地址 |
| `LLM_MODEL` | `deepseek-v4.1-flash` | 默认模型，可在设置页覆盖 |
| `PORT` | `8787` | 本地服务端口 |
| `HOST` | `127.0.0.1` | 监听地址；设为 `0.0.0.0` 可让局域网设备访问 |

## 数据存储

- 所有学习数据保存在 `data/lingo.db`（SQLite，使用 Node 内置 `node:sqlite`，无需额外安装数据库）。
- 删除 `data/` 目录即可重置全部学习记录。

## 语音说明

- 语音识别（Web Speech API）推荐 Chrome / Edge。Chrome 的语音识别依赖网络，部分网络环境可能需要代理；如果识别失败，直接用文字输入完全不影响其他功能。
- 朗读使用浏览器自带的 `speechSynthesis`，可在设置里选择英语声音和语速。

## 技术栈

- 后端：Node.js + Express 5 + TypeScript（`tsx` 运行）+ `node:sqlite`
- 前端：React 19 + Vite + TypeScript + 手写 CSS（无 UI 框架）
- LLM：OpenAI 兼容的 Chat Completions，默认请求 `https://opencode.ai/inference/go/openai/v1/chat/completions`，带稳定的 `x-opencode-session` 头以配合 Go 的路由与缓存。

```
server/
  index.ts       API 路由、prompt、JSON 归一化
  db.ts          SQLite 表结构与数据访问
  llm.ts         OpenCode Go 调用、JSON 解析、额度查询
  srs.ts         简化的 SM-2 间隔重复算法
  scenarios.ts   口语场景定义
  env.ts         .env 读写
src/
  App.tsx        页面外壳与导航
  pages/         Dashboard / Vocab / Roleplay / Writing / Mistakes / History / Interview / Settings
  lib/speech.ts  语音识别与朗读封装
  styles.css     全部样式
```

## 下一步

- 面试陪练模块：简历 + JD 解析、逐题追问、STAR 评分、复盘报告、英文面试模式。
- 可选扩展：Telegram 适配层、更多题型、导出学习报告、自动 TTS 音频。

## License

本项目基于 [MIT License](./LICENSE) 开源。
