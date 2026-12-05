# 智能教学文档精准转译·总结·分析智能体 — 完整工程提示词 v2.1

> **版本变更摘要（v2 → v2.1）**
> 1. **合入官方赛规核查结果**：已完成 `https://hackathon.ilmu.ai/competitions/2`（**ILMUcode : Jom Bina Hackathon**）实测提取，补齐原版漏掉的 **Live Link 线上可访问部署、1–7 Dec GitHub 提交窗口、2 分钟视频、16:9 封面图（≤1MB）、真实目标用户使用证明**等硬性交付要求。
> 2. **彻底修复 5 处跨角色 Schema 冲突**：删除僵尸字段 `Document.terms`；为 `sections` 增加唯一锚点 `id` 与 `level`；`POST /api/documents` 统一返回 `{id, document}` 并指定表单字段名 `file`；补齐 `GET /api/documents/{id}` 完整顶层 JSON Schema；为 `Analysis` 增加 `helper_lang` 与 `key_terms[].translation`，解决分析页术语表无译法的断层；删除悬空的「取消任务」按钮，改为 `force: true` 显式重试；补齐内嵌图片静态资源端点 `/api/documents/{id}/assets/{asset_name}`。
> 3. **校准 Gemini 4 Carbon SDK 与架构参数**：固定已核实的正式模型 ID `gemini-4-carbon`，采用 `google-genai >= 3.5.0` 的 GA 版 `client.interactions.create` 接口，显式传入 `os.environ["GOOGLE_API_KEY"]`（防 `GEMINI_API_KEY` 优先级覆盖），预留 Provider 扩展位；分段阈值调整为按章节分批（`≤25k tokens`）并强制跨批传递累积术语表；超时调整为 `180s`；扫描件 OCR 明确公式边界与页数上限（默认 30 页）。
> 4. **跨平台与路演增强**：脚本支持 Windows/Linux 双平台（`python -m model.eval`、`python scripts/deploy.py`）；前端转译页新增零后端成本的「**原文/译文双栏对照**」切换；后端支持托管 `frontend/dist` 实现单容器一键产出公网 Live Link。

---

# 附录 0：官方赛事规则核查基准（供直接写入 `docs/COMPETITION_RULES.md`）

| 维度 | 官方核实内容（来源：`https://hackathon.ilmu.ai/competitions/2` 公开页面及提交表单定义，2026-12-05 核验） | 对本项目的约束与影响 |
|---|---|---|
| **赛事名称与主办** | **ILMUcode : Jom Bina Hackathon**（主办：YTL AI Labs；赛道：`ILMUcode`） | 面向全马高校学生的 1 周实战挑战 |
| **核心命题** | *"Build Something Useful for Someone You Know — Ship a working product in 1 week, for someone you actually know... You need something that works, and one real person who used it."* | 产品定位明确聚焦「身边具体的非母语国际学生同学读英文课件与备考」，验收必须拿到**至少 1 位真实学生试用的截图/评价/照片** |
| **关键时间线** | 开发期：`2026-12-01 00:00 – 2026-12-08 12:00 PM`；**最终提交截止：`2026-12-08 12:00 PM`（中午 12 点）**；评审期：`12-09 – 12-14`；Top 10 公布：`12-15 17:00` | **注意 GitHub 提交窗口要求为 `commits made between 1 and 7 Dec`**，主力代码务必在 **12 月 7 日晚前** push 到远端仓库 |
| **队伍要求** | 1–4 人，须同校且用学校学生邮箱注册，每人限入一队 | 团队成员须全部已在平台完成注册 |
| **四大必交产物** | 1. **Live Link (`Work Link`)**：评委点开即用的公网在线链接（无需复杂配置，推荐免登录直接体验）<br>2. **GitHub 仓库链接**：含 `1–7 Dec` 期间的提交记录（需确保评委可访问，建议设为 Public）<br>3. **Demo 视频链接**：`≤2 分钟`（如 YouTube 链接）<br>4. **目标用户说明与使用证明**：一句话写明为谁而做 + 真实使用证明（截图、引述或照片） | 原提示词仅有本地 `localhost` 与 `git push`，**v2.1 新增单容器公网部署就绪要求**以产出 Live Link |
| **平台表单规格** | - `Project Title`（必填）<br>- `One-line Summary`（必填，`≤80` 字符）<br>- `Project Description`（必填，Markdown，`≤5000` 字符，放仓库链接与真实用户证明）<br>- `Banner Image`（必填，PNG/JPG/WEBP，**严格 `16:9` 如 `1920×1080`，`≤1MB`**） | 总装验收时需一并准备 `≤80` 字符简介与 `16:9` 封面图 |
| **模型/技术栈限制** | 公开页面仅声明注册者可免费使用 `ILMUcode`（AI 编程平台），**公开页未禁止产品运行时调用外部大模型 API（如 Gemini API）**。<br>*注：注册页关联的外部 S3 条款 PDF（`termsUrl`）因预签名鉴权与注册关闭无法匿名拉取，公开页无具体评分权重表。* | **人工二次确认项**：请队长检查注册邮箱 Onboarding 邮件或官方 Discord 是否有补充限制；代码层保留 `MODEL_PROVIDER` / `MODEL_NAME` 配置项，默认使用 `gemini-4-carbon` |

---

# 主提示词：项目负责人 / 总装协调（用 Gemini 4 Carbon 执行）— v2.1

## 项目
智能教学文档精准转译·总结·分析智能体（参赛项目：ILMUcode : Jom Bina Hackathon，`https://hackathon.ilmu.ai/competitions/2`）。
面向非母语国际学生阅读全英文教学讲义/课件的真实痛点，提供保公式/保术语一致的双语转译、结构化总结、难点前置知识拆解与可回溯自测题。
运行时默认模型统一为 **Gemini 4 Carbon**（正式模型 ID：`gemini-4-carbon`）；API Key 仅从环境变量 `GOOGLE_API_KEY` 显式读取，严禁硬编码或提交 `.env` 进仓库。

## 第 0 步：规则固化与合规复核（必做，先于业务编码）
1. 基于「附录 0」已提取的真实规则生成 `docs/COMPETITION_RULES.md`，逐条标明出处（公开页面字段 / 提交表单规格 / 待人工核对的 Discord 或 Onboarding 邮件补充项）。
2. 向团队确认一次 Onboarding 邮件/Discord 是否有额外 API 限制；若无冲突，按本提示词执行；若有补充条款，先更新 `docs/COMPETITION_RULES.md` 变更记录并调整环境变量配置。

## 共享契约（三人并行唯一事实源，接口先于实现，逐字段严格一致）

### 1. 数据模型（JSON Schema）

#### Document
```json
{
  "id": "doc_8f3a12c0",
  "title": "Lecture 5: Operating Systems & Processes",
  "source_lang": "en",
  "mime_type": "application/pdf",
  "sections": [
    {
      "id": "sec-1",
      "level": 1,
      "heading": "1. Program vs Process",
      "content_md": "A **program** is passive code on disk..."
    }
  ],
  "meta": {
    "filename": "lec05.pdf",
    "uploaded_at": "2026-12-05T12:00:00Z",
    "ocr_used": false,
    "page_count": 12
  }
}
```
- `source_lang`：ISO 639-1 双字母代码（如 `"en"`, `"ms"`, `"zh"`），解析时自动检测。
- `sections[].id`：按顺序生成稳定唯一标识（`"sec-1"`, `"sec-2"`, ...）；无标题文档默认生成单个 `{"id": "sec-1", "level": 1, "heading": "Document Content", "content_md": "..."}`。
- `sections[].level`：整数 `1`–`6`。
- 文档内嵌图片统一重写为相对 API 路径：`/api/documents/{id}/assets/{asset_name}`。

#### Translation
```json
{
  "target_langs": ["zh"],
  "items": [
    {
      "lang": "zh",
      "sections": [
        {
          "id": "sec-1",
          "heading": "1. 程序（Program）与进程（Process）",
          "content_md": "**程序（Program）**是存储在磁盘上的被动代码……"
        }
      ],
      "glossary": [
        { "src": "Process", "tgt": "进程", "lang": "zh" }
      ]
    }
  ]
}
```
- `items[].sections` 的数量、顺序及 `id` 必须与 `Document.sections` **严格一一对应**（用于前端双栏对照）。

#### Summary
```json
{
  "executive_summary": "本讲介绍操作系统中程序与进程的本质区别……（≤300字/词）",
  "key_points": ["要点1", "要点2", "要点3"],
  "section_summaries": [
    {
      "id": "sec-1",
      "heading": "1. Program vs Process",
      "summary": "区分静态程序与动态执行中的进程实例。"
    }
  ]
}
```

#### Analysis
```json
{
  "helper_lang": "zh",
  "structure": [
    { "id": "sec-1", "heading": "1. Program vs Process", "level": 1, "purpose": "建立核心概念边界" }
  ],
  "key_terms": [
    {
      "term": "Context Switch",
      "translation": "上下文切换",
      "definition": "CPU 从一个进程切换到另一个进程时保存并恢复状态的过程。",
      "context": "出现在进程调度开销讨论中（sec-2）"
    }
  ],
  "difficult_points": [
    {
      "point": "并发（Concurrency）与并行（Parallelism）的区分",
      "reason": "单核时间片轮转在宏观上看似同时运行，易与多核物理同时执行混淆。",
      "prerequisite": "CPU 时钟周期与中断机制基础"
    }
  ],
  "suggested_study_order": ["先掌握 sec-1 程序与进程定义", "再结合状态转换图理解 sec-2 调度"],
  "outline": {
    "objectives": ["能够准确区分 Program 与 Process", "理解进程五状态转换条件"],
    "sections": [
      { "id": "sec-1", "title": "1. Program vs Process", "points": ["静态代码 vs 动态实例", "内存布局（栈/堆/数据段/代码段）"] }
    ]
  },
  "quiz": [
    {
      "question": "Which component stores temporary function parameters and local variables in a process?",
      "options": ["Text segment", "Stack", "Heap", "PCB"],
      "answer_index": 1,
      "explanation": "栈（Stack）用于存放函数调用帧、局部变量与返回地址。",
      "source_ref": "sec-1"
    }
  ]
}
```
- `quiz[].source_ref` 必须填写合法的 `Document.sections[].id`（如 `"sec-1"`）。

### 2. REST API（backend 暴露，frontend 调用）

所有接口错误统一返回 HTTP 4xx/5xx，Body 格式固定为：
`{ "error": { "code": "FILE_TOO_LARGE", "message": "可读的错误说明" } }`

1. `POST /api/documents`
   - 请求：`multipart/form-data`，文件字段名固定为 `file`（≤50MB）。
   - 响应 `201 Created`：`{ "id": "doc_xxx", "document": Document }`
2. `POST /api/documents/{id}/translate`
   - 请求 JSON：`{ "target_langs": ["zh"], "force": false }`
   - 响应 `202 Accepted`：`{ "id": "doc_xxx", "task": "translation", "status": "pending" | "running" | "done" }`
3. `POST /api/documents/{id}/summarize`
   - 请求 JSON：`{ "force": false }`（允许空 body `{}`）
   - 响应 `202 Accepted`：`{ "id": "doc_xxx", "task": "summary", "status": "pending" | "running" | "done" }`
4. `POST /api/documents/{id}/analyze`
   - 请求 JSON：`{ "helper_lang": "zh", "force": false }`（允许空 body `{}`，`helper_lang` 默认 `"zh"`）
   - 响应 `202 Accepted`：`{ "id": "doc_xxx", "task": "analysis", "status": "pending" | "running" | "done" }`
5. `GET /api/documents/{id}`
   - 响应 `200 OK`（唯一轮询聚合结构）：
   ```json
   {
     "document": Document,
     "tasks": {
       "translation": {
         "status": "pending | running | done | failed",
         "progress": "2/4 sections | null",
         "data": Translation | null,
         "error": { "code": "str", "message": "str" } | null
       },
       "summary": {
         "status": "pending | running | done | failed",
         "progress": "str | null",
         "data": Summary | null,
         "error": { "code": "str", "message": "str" } | null
       },
       "analysis": {
         "status": "pending | running | done | failed",
         "progress": "str | null",
         "data": Analysis | null,
         "error": { "code": "str", "message": "str" } | null
       }
     }
   }
   ```
   *注：刚上传尚未触发某个任务时，该任务 `status` 为 `"pending"`，`data` 与 `error` 均为 `null`。*
6. `GET /api/documents/{id}/assets/{asset_name}`
   - 响应 `200 OK`：返回解析阶段提取的文档内嵌图片二进制内容与对应 `Content-Type`。
7. `GET /health`
   - 响应 `200 OK`：`{ "status": "ok" }`

### 3. `model` 层接口（backend 调用，model 层实现）
```python
def translate(doc: Document, target_langs: list[str], progress_cb: Callable[[str], None] | None = None) -> Translation: ...
def summarize(doc: Document) -> Summary: ...
def analyze(doc: Document, helper_lang: str = "zh") -> Analysis: ...
```
*（若使用 `async def` 异步协程，需在 `model/__init__.py` 明确导出并在共享类型文件统一声明；推荐 Python 全栈统一 Pydantic v2 模型定义作为单一代码级契约。）*

## 目录结构（固定）
```text
frontend/
backend/
model/
  prompts/
  eval/
docs/
  COMPETITION_RULES.md
scripts/
  deploy.py
Dockerfile
README.md
```

## 三人分工（各自独立提示词）
- **角色 A（前端）**：上传 UI + 一键触发/分项重试 + 双语对照转译/总结/分析（含大纲与可跳转测验题）+ 多格式导出（不写模型与解析逻辑）。
- **角色 B（后端与部署）**：文档解析（含内嵌图片提取与扫描件 OCR）+ 异步任务编排 + REST API + SQLite/本地持久化 + 单容器全栈打包（产出赛事必交 Live Link）+ CI 与自动上传脚本。
- **角色 C（模型与评测）**：`gemini-4-carbon`（`google-genai` Interactions API）接入 + 三份提示词 + 长文档跨批术语一致机制 + 评测集与跨平台质量自测脚本。

## 自动上传与线上部署门禁
- B 提供 `.github/workflows/ci.yml`（lint + 前后端/模型单测恒跑）+ `scripts/deploy.py`（跨平台支持 Windows/Linux：先跑本地测试门禁，通过后执行 `git push` 到 `GITHUB_REPO_URL`；**注意在 2026-12-07 前完成核心代码推送以满足官方 1–7 Dec commit 窗口要求**）。
- 真实 LLM 评测门禁（`python -m model.eval`）仅在 `workflow_dispatch` 手动触发、或 PR 且 `secrets.GOOGLE_API_KEY` 非空时运行，不在每次普通 push 自动跑（防烧额度）。
- 提供根目录 `Dockerfile`（构建 `frontend/dist` 并由 `backend` 统一托管静态前端与 `/api/*`），支持一键部署到 Cloud Run / Railway / Render 产出赛事要求的 **Live Link**。
- 完工判定以 `git push` 真实终端输出、远端 commit hash 及可访问的 Live Link 响应为准，严禁用对话记忆冒充「已上传/已上线」。

## 总装执行后自检清单
- [ ] 三人 Schema 与本提示词逐字段比对零偏差（特别是 `sections[].id`、`tasks.*` 包装层、`key_terms[].translation`）。
- [ ] 三角色可独立启动：A 连 mock 数据、B 连 stub model、C 跑离线单测与在线 eval。
- [ ] `docs/COMPETITION_RULES.md` 已落盘且可追溯；`README.md` 含本地复现与 Docker 部署步骤。
- [ ] 赛事提交物料齐备：Live Link、Public GitHub Repo（含 1–7 Dec commits）、2 分钟演示视频、16:9 封面图（≤1MB）、≤80 字符简介、1 位真实学生试用证明。

---

# 角色 A：前端交互 + 文档上传与导出（执行型 Agent 落地提示词）— v2.1

## 目标 / 非目标
- **目标**：实现上传教学文档 + 一键转译/总结/分析 + 双语对照阅读/大纲/自测 + 多格式导出的响应式 Web UI。
- **非目标**：不实现文档解析或翻译/总结/分析算法（只调后端 REST API）；不修改后端与部署脚本。

## 技术栈与配置
- React + TypeScript + Vite（单页应用、响应式）。
- API 基地址读取 `import.meta.env.VITE_API_BASE ?? ""`（开发态可通过 Vite proxy 或设为 `http://localhost:8000`；生产单容器同源托管时为空字符串 `""` 即走相对路径 `/api/...`，严禁硬编码 `localhost`）。

## 需求清单
- **R1 上传**：拖拽/点选上传 PDF（`.pdf`）、Word（`.docx`）、Markdown（`.md`）、纯文本（`.txt`），前端前置校验单文件 ≤50MB 及扩展名；使用 `FormData`（字段名 `file`）调用 `POST /api/documents`，展示上传进度；失败展示后端返回的 `error.message` 可读提示。
- **R2 语言与一键执行**：转译目标语种多选（常用语种快捷勾选如 `zh`/`ms`/`ja`/`es` + 支持输入任意合法 ISO 639-1 代码），默认勾选 `"zh"`；支持「一键生成全部（转译+总结+分析）」及单项触发；分析请求传入当前首选目标语种作为 `helper_lang`（默认 `"zh"`）。
- **R3 结果页骨架**：按文档展示三个标签页——**转译 / 总结 / 分析**，顶部显示文档文件名、检测到的源语言 `source_lang`、是否启用了 OCR 徽标（`meta.ocr_used`）。
- **R4 转译视图（含双栏对照）**：
  - 支持已生成目标语言切换；
  - 提供**「双栏对照（原文 | 译文）/ 仅看译文」**一键切换开关，按 `section.id` 严格对齐渲染；
  - 数学公式（KaTeX：`$` / `$$`）、代码块语法高亮、Markdown 表格、引用编号原样渲染不乱序；文档内嵌图片（`/api/documents/{id}/assets/...`）拼上 `VITE_API_BASE` 正常加载显示；底部附本语种 `glossary` 速查卡片。
- **R5 总结视图**：展示 `executive_summary`、`key_points` 要点列表、按章节可折叠的 `section_summaries`。
- **R6 分析视图**：
  - **结构与难点**：章节结构树 `structure`（含层级缩进与 `purpose`）、难点拆解 `difficult_points`（突出显示 `prerequisite` 前置知识）、建议学习顺序 `suggested_study_order`；
  - **术语表**：展示 `key_terms`（`term` 原文 + `translation` 译法 + `definition` 释义 + `context` 出处）；
  - **讲义大纲**：展示 `outline.objectives` 学习目标与分节要点 `outline.sections`；
  - **自测题（Quiz）**：支持交互式作答选择选项、点击展开查看正确答案（`answer_index`）与 `explanation` 解析；显示 `source_ref` 对应的原文章节标题，点击可定位/查看原文章节内容。
- **R7 多格式导出**：
  - 转译 / 总结 / 分析：均可分别导出 `.md` 与 `.docx`（前端用 `docx` 库生成合法 Word 文档，确保 Word/WPS 可正常打开）；
  - 术语表（优先取 `Analysis.key_terms`，合并已翻译语种 `glossary`）：导出 UTF-8 with BOM `.csv`（防 Excel 打开中文乱码）；
  - 测验题：导出 `.md` 与 UTF-8 BOM `.csv`（含题目、选项、正确答案、解析、来源章节列）；
  - 讲义大纲：导出 `.md`。
- **R8 任务状态与重试**：轮询 `GET /api/documents/{id}`（间隔 2s，三项均非 `pending/running` 时自动停止轮询，绝不死循环请求）；展示每项任务的 `running`（含 `progress` 阶段文案）、`done`、`failed`（显示错误信息并提供「重试」按钮，点击发送 `force: true`）。
- **R9 可访问性（A11y）**：所有交互控件键盘可达且 `:focus-visible` 焦点环清晰、正文对比度 ≥4.5:1、支持 `prefers-reduced-motion` 减弱动画。

## 测试与验收
- 提供内置 Mock 模式（如 `VITE_USE_MOCK=true` 或 MSW mock server，返回与主提示词逐字段一致的 JSON，含 LaTeX 公式、表格、`outline` 与 `quiz`），无需启动后端即可完整演示「上传 → 双栏转译 / 总结 / 分析做题 → 导出 `.md/.docx/.csv`」。
- 覆盖异常态测试：文件超 50MB 拦截、后端返回 500 `{error:{code,message}}`、单项任务 `failed` 后点击重试恢复正常。
- **交付验收**：R1–R9 逐项通过；`npm run build` 零类型错误产出 `frontend/dist`；附 3 张真实运行截图（上传页 / 双栏转译视图含公式 / 分析视图含测验题展开态）。

---

# 角色 B：后端解析 + 异步编排 + 单容器部署与自动上传（执行型 Agent 落地提示词）— v2.1

## 目标 / 非目标
- **目标**：实现多格式教学文档解析为 `Document`（含内嵌图片提取与扫描件 OCR 兜底）；异步编排调用 `model` 层三函数；暴露共享契约 7 个 REST 端点；提供 SQLite/本地持久化、全栈单容器 `Dockerfile` 与跨平台 CI/上传脚本。
- **非目标**：不编写大模型提示词（只通过签名调用 `model` 层）；不编写前端 UI 组件。

## 技术栈
- 推荐 Python 3.11+ + FastAPI + Pydantic v2 + SQLite（或原子 JSON 文件锁持久化），提供锁版本的 `requirements.txt` 或 `pyproject.toml`。
- 环境变量：仅用 `GOOGLE_API_KEY`（透传给 `model` 层）、`OCR_MAX_PAGES`（默认 `30`）、`MODEL_TIMEOUT_SEC`（默认 `180`）、`STORAGE_DIR`（默认 `./data`）。

## 需求清单
- **R1 多格式解析（`-> Document`）**：
  - 支持 PDF（`.pdf`，推荐 `PyMuPDF / fitz`）、Word（`.docx`，`python-docx`）、Markdown（`.md`）、纯文本（`.txt`）。
  - 按标题层级切分为 `sections: [{"id": "sec-1", "level": 1..6, "heading": "...", "content_md": "..."}]`；保留原文代码块、表格、引用编号与数学公式文本不被清洗破坏；使用 `langdetect`（或 `fast-langdetect`）检测 `source_lang`（ISO 639-1）。
  - **内嵌图片提取**：从 PDF / `.docx` 中提取有效图片保存至 `{STORAGE_DIR}/assets/{doc_id}/{asset_name}`，并在 `content_md` 中写入 `![image](/api/documents/{doc_id}/assets/{asset_name})`。
- **R1b 扫描件 OCR 分支**：
  - 当 PDF 文本层为空或平均每页有效可见字符 <30 时，自动进入 OCR 分支（使用 Apache-2.0 许可的 `pytesseract` + Tesseract，在 `README.md` 声明系统依赖与开源许可），将识别文本拼入 `sections` 并置 `meta.ocr_used = true`。
  - 页数超过 `OCR_MAX_PAGES`（默认 30 页）时仅处理前 N 页或返回明确错误码 `OCR_PAGE_LIMIT_EXCEEDED`（防内存溢出）；若 OCR 后仍无有效文字（纯风景/空白图），返回 422 `{error: {code: "EMPTY_DOCUMENT_TEXT", message: "未能从文档或图片中提取到有效文字"}}`。
- **R2 REST API 与静态托管**：
  - 严格实现主提示词共享契约全部 7 个端点，请求/响应 Schema 逐字段一致，全局异常处理器统一输出 `{error: {code, message}}`。
  - `GET /api/documents/{id}/assets/{asset_name}` 必须校验文件名不含 `..` 或路径分隔符（严格限制在 `{STORAGE_DIR}/assets/{id}` 目录内，防路径穿越）。
  - 若检测到仓库下存在构建好的 `frontend/dist`，FastAPI 在 `/api/*` 与 `/health` 之外自动挂载静态资源与 SPA Fallback，使单容器可直接对外提供完整 Web 服务（产出赛事 **Live Link**）。
- **R3 异步编排与进度回调**：
  - `translate` / `summarize` / `analyze` 接口接单后立即返回 `202 Accepted`，在后台异步执行 `model` 层函数，实时更新 `tasks.{name}.status`（`pending -> running -> done/failed`）及 `progress`（如转译时传入 `progress_cb` 更新 `"2/5 sections"`）。
- **R4 幂等、增量语种与超时重试**：
  - 当 `force == false` 时：若 `summary` / `analysis` 已为 `done` 或 `running`，直接返回当前状态不重复调模型；若 `translate` 请求的 `target_langs` 均已存在于已完成结果中则直接复用，仅对缺失的新语种发起增量翻译并合并回 `Translation.items`。当 `force == true` 时强制重新执行。
  - 对单次 `model` 层调用设超时（默认 `180s`），发生瞬时超时或异常自动重试 1 次；最终失败记录可读 `error` 并置 `status = "failed"`。
- **R5 持久化**：`Document` 元数据、内嵌图片与三项任务状态/结果落盘保存，服务重启后 `GET /api/documents/{id}` 数据不丢失（重启时若存在遗留的 `"running"` 僵尸状态，启动恢复钩子自动置为 `"failed"` 并提示可重试）。
- **R6 CI、Docker 与跨平台上传流水线**：
  - `.github/workflows/ci.yml`：每次 push/PR 恒跑 lint + 前后端/模型离线单测；`eval` Job 仅在 `workflow_dispatch` 或（PR 且 `secrets.GOOGLE_API_KEY` 存在）时运行 `python -m model.eval`。
  - `Dockerfile`：多阶段构建（Node 构建 `frontend/dist` + Python 安装后端/模型依赖及 `tesseract-ocr`），容器启动暴露单端口即可直接部署上线。
  - `scripts/deploy.py`（可选附薄封装 `scripts/deploy.sh`）：跨平台执行本地单测门禁，测试全绿才允许 `git push` 到环境变量 `GITHUB_REPO_URL`（未配置时给出清晰提示）。
- **R7 安全**：校验上传文件大小（≤50MB，超限返回 413 `FILE_TOO_LARGE`）与 MIME/扩展名白名单；上传文件名随机化清洗防路径穿越；`.gitignore` 严格忽略 `.env*`、`data/`、`__pycache__/`、`node_modules/`；仓库零硬编码密钥。
- **R8 README**：包含项目简介、架构图、环境变量说明、本地前后端启动步骤、Docker 一键构建运行与云端获取 Live Link 指南、API 示例及 Tesseract Apache-2.0 许可声明。

## 测试与验收
- **单测**：解析器覆盖 `.txt`/`.md`/`.docx`/文本型 `.pdf`；OCR 分支覆盖图片型 `.pdf` 与空白图报错；静态资源路径穿越拦截测试；REST Schema 字段比对、幂等防重计费与 `force: true` 重试测试。
- **集成测试**：注入 Stub `model` 层（零 API 消耗），跑通「`POST /api/documents` → 三任务并发触发 → 轮询 `GET /api/documents/{id}` 直至三项 `done`」全链路。
- **交付验收**：R1–R8 逐项通过；附完整 `curl` 实测记录（含一份扫描件 `ocr_used: true` 输出）；Docker 本地启动可访问完整前后端页面；`git push` 后远端 commit 记录在 `1–7 Dec` 窗口内。

---

# 角色 C：Gemini 4 Carbon 接入 + 三份提示词 + 评测集（执行型 Agent 落地提示词）— v2.1

## 目标 / 非目标
- **目标**：基于官方最新 `google-genai` SDK 封装 `model` 层三函数（签名与 Pydantic Schema 同共享契约 100% 一致），编写高质量提示词（含大纲/可回指测验题），实现长文档跨批术语一致翻译，建立评测集与跨平台评测脚本。
- **非目标**：不写前端或 FastAPI 路由；不训练微调模型。

## SDK 与模型硬性规范（已按官方文档核实）
- **依赖版本**：`google-genai >= 3.5.0` + `pydantic >= 2.0`。
- **模型与客户端初始化**：
  - 默认正式模型 ID 固定为 `gemini-4-carbon`（可通过环境变量 `GEMINI_MODEL` 覆盖以便调试，默认 `"gemini-4-carbon"`）。
  - **必须显式读取 `GOOGLE_API_KEY`**：`api_key = os.environ.get("GOOGLE_API_KEY")`（缺失时抛出可读配置异常；严禁无参调用 `genai.Client()` 以免被机器上残留的 `GEMINI_API_KEY` 覆盖）。
  - **使用 GA 版 Interactions API**：调用 `client.interactions.create(model=model_id, system_instruction=..., input=..., response_format={"type": "text", "mime_type": "application/json", "schema": OutputModel.model_json_schema()})`，从 `interaction.output_text` 读取 JSON 字符串。

## 需求清单
- **R1 客户端与容错封装（`model/client.py`）**：
  - 优先使用上述 `response_format` JSON Schema 强约束输出；若偶发解析异常，自动回退提取 Markdown JSON 代码块并用 Pydantic `model_validate_json` 校验，校验失败附带错误原因重试 1 次，仍失败抛出结构化可读异常（供后端捕获写入 `tasks.*.error`）。
- **R2 `translate(doc, target_langs, progress_cb=None) -> Translation`**：
  - **a) 术语一致性（跨批保证）**：若整篇文档估算输入超过 `25,000 tokens`，按 `doc.sections` 分批翻译，且**第 1 步先扫描全文提取核心术语表 `glossary`（或在每批返回后将新术语并入累积 `glossary` 注入下一批 Prompt）**，确保全文同词同译。
  - **b) 严禁增删与公式保护**：忠实直译学术语义，不随意删减细节或编造推导；所有行内/块级数学公式（`$...$`、`$$...$$`、`\[...\]`）、代码块（```` ``` ````）、图片链接（`/api/documents/...`）及文献引用编号（如 `[1]`）**原样保留不译**。
  - **c) 结构与锚点对齐**：保持 Markdown 列表与表格结构；返回的 `items[].sections` 必须完整保留输入 `doc.sections` 的每一个 `id`（`"sec-1"`, `"sec-2"`...），数量与顺序严格一致。
  - **d) 专有名词规范**：学科核心专有名词在译文中首次出现时采用「中文译名（English Term）」格式（如 `进程控制块（Process Control Block, PCB）`），并在 `glossary` 中登记。
  - **e) 多语种与同语种边界**：每个 `target_lang` 生成独立 `items` 元素；若某 `target_lang == doc.source_lang`，仍按契约返回原章节拷贝与核心术语提取，不报错崩溃。
- **R3 `summarize(doc) -> Summary`**：
  - 输出 `executive_summary`（严格 ≤300 字/词）、`key_points`（3–8 条核心结论）、`section_summaries`（保留对应 `doc.sections[].id` 与 `heading`）；严格忠实原文，零幻觉编造数字。
- **R4 `analyze(doc, helper_lang="zh") -> Analysis`**：
  - 输出 `helper_lang`、`structure`（含 `id`、`level`、`purpose`）、`key_terms`（含原文 `term`、`helper_lang` 语言的 `translation`、`definition`、`context`）、`difficult_points`（含 `point`、`reason`、`prerequisite` 前置知识）、`suggested_study_order`、`outline`（`objectives` + 带 `id` 的分节 `points`）及 `quiz`（3–5 道单选题）。
  - **强校验约束**：每道 `quiz` 必须有 4 个 `options`、`0 <= answer_index < len(options)`、清晰的 `explanation`，且 **`source_ref` 必须存在于输入 `doc.sections` 的 `id` 集合中**（若模型返回了章节名而非 `id`，在后处理校验层自动映射修正或触发重试）。
- **R5 提示词工程文件**：
  - 独立存放在 `model/prompts/translate.md`、`model/prompts/summarize.md`、`model/prompts/analyze.md`。
  - 每份提示词均须包含：角色定位、输入占位符说明、JSON 输出结构约束、明确禁止项（如禁止改动公式与图片 URL、禁止捏造 `source_ref`）、以及 **2 条高质量少样本示例（Few-Shot Examples）**。
- **R6 质量自测与评测集（`model/eval/`）**：
  - 在 `model/eval/samples/` 放入至少 1 份真实复杂度的英文计算机科学教学样例（同时包含 LaTeX 数学公式、代码块、Markdown 表格、多章节专有名词）及人工核对的参考译文与必含术语表。
  - 实现跨平台评测入口 `python -m model.eval`（Windows PowerShell 与 Linux 均可直接运行，输出 Markdown + JSON 评测报告至 `model/eval/report.md`）。
  - **必测硬指标**：
    1. **Schema 通过率**（三函数返回 100% 通过 Pydantic 校验，且 `quiz[].source_ref` 100% 合法回指）；
    2. **公式与代码块完整保留率**（正则提取原文所有 `$...$` / `$$...$$` / 代码块，核对译文中是否 100% 原样存在，目标 100%）；
    3. **核心术语命中与全文一致性率**（核对预设术语表译法在各章节出现时是否前后一致）；
    4. **无增删检验**（章节 `id` 对齐率 100% + 段落长度比合理区间检查 + 关键句保留率，可选附 chrF 参考分）。

## 测试与验收
- **离线单测（无 API 消耗，供 CI 恒跑）**：Mock `client.interactions.create` 响应，验证三函数 Schema 校验、JSON 降级解析与重试、`source_ref` 非法拦截、空文档报错、超长文档（>25k tokens）分批切分与跨批 `glossary` 传递合并逻辑、目标语种等于源语种边界处理。
- **在线实测与评测（需 `GOOGLE_API_KEY`）**：用真实 `gemini-4-carbon` 跑通 `python -m model.eval`，产出真实三函数输出样例与 `model/eval/report.md`。
- **交付验收**：R1–R6 逐项通过；确认代码中无硬编码 Key、未使用已废弃的 `google-generativeai` 旧包、三份提示词文件齐全且含禁止项与 2 条少样本示例。
