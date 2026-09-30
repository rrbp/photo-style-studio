# 纸间实验室｜完整使用说明书

> 适用项目：纸间 Photo Style Studio
> 本地网址：<http://127.0.0.1:4173/>
> 项目程序：`D:\PhotoStyleStudio`
> 用户数据：`D:\PhotoStyleStudioData`
> 本说明书版本：2026-09-30（D 盘迁移、Git 可移植结构与网页 API 配置）

纸间实验室是一个本地运行的照片风格化网页。它有两条彼此独立的创作路径：

1. **基础质感**：浏览器在本机直接套用滤镜，不调用 AI，不消耗 API 余额。
2. **创作 Skill**：读取安装在本机数据目录的 Skill 运行提示词，调用图片模型重新创作。原图不会自动保存，AI 成图也会先在网页预览，确认满意后才保存。

本项目是独立实现，不包含、复制或反编译 Kapi 或其他应用的专有模型、滤镜和素材。相似效果来自公开 Skill、通用图像模型以及本项目自己的提示词与版式实现。

---

## 1. 快速开始

### 1.1 启动网站

最简单的方法是双击：

`D:\PhotoStyleStudio\start-local.cmd`

启动脚本会：

1. 检查 `http://127.0.0.1:4173/api/health`；
2. 如果服务尚未运行，在后台启动 Node.js 服务；
3. 等待服务就绪；
4. 自动打开浏览器中的纸间实验室。

也可以在 PowerShell 中手动启动：

```powershell
Set-Location D:\PhotoStyleStudio
npm start
```

如果服务已经在后台运行，只需重新打开 <http://127.0.0.1:4173/>。F5 只刷新网页，不会启动一个已经停止的服务。

### 1.2 关闭网站

关闭浏览器标签页不会停止后台服务。通常让它保持运行即可；它只监听本机地址 `127.0.0.1`，局域网和公网设备无法直接访问。

如需手动停止，可在 PowerShell 中运行：

```powershell
$studioPid = (Get-NetTCPConnection -LocalPort 4173 -State Listen).OwningProcess
Stop-Process -Id $studioPid
```

### 1.3 最短使用流程

1. 点击“选择照片”或把照片拖入导入区。
2. 选择“基础质感”或“创作 Skill”。
3. 选择比例；基础质感还可以调整强度和水印。
4. 基础质感：查看即时预览后点“保存到本地”或“下载 PNG”。
5. 创作 Skill：第一次点击“AI 生成预览”；图片生成后先在网页查看，满意后第二次点击“保存到本地”。

### 1.4 换电脑或从 GitHub 恢复

项目已拆分为两个同级目录：

- `PhotoStyleStudio`：可提交到 GitHub 的程序、文档和 Skill 运行提示词；
- `PhotoStyleStudioData`：不会提交到 Git 的 API Key、原片、成图、日志、缓存和本地模型。

在新电脑克隆仓库后，先安装 Node.js 18+、Python 3.11/3.12 和 Git，然后依次运行：

1. `setup-local.cmd`：创建同级数据目录、Python 虚拟环境并安装依赖；
2. `start-local.cmd`：启动服务并打开网页；
3. 在页面左侧最下方填写 API 设置。

项目可以放在任意盘符。数据目录会自动建立在项目目录旁边，例如项目为 `D:\PhotoStyleStudio` 时数据目录为 `D:\PhotoStyleStudioData`。

---

## 2. 导入照片

支持格式：

- JPG / JPEG
- PNG
- WEBP

单张文件上限为 **200MB**，因此相机拍摄的 20–30MB 原片可以直接使用。服务端请求上限额外预留到了 320MB，用来容纳 Base64 编码后的图片和保存数据。

导入后，页面会显示文件名、像素尺寸和文件大小。点击“更换”可以换图。

### 原片如何处理

- 只预览基础质感时，照片留在浏览器和本机。
- 使用创作 Skill 时，网页会把参考图最长边缩放到 2048px，并以 JPEG 90% 质量发送给中转生图接口。Skill 成图清晰度取决于图片模型与中转服务，不使用基础质感的导出画质档位。
- 点击“保存到本地”时，原始导入文件会另存到 `D:\PhotoStyleStudioData\uploads`。

---

## 3. 基础质感：本地滤镜

基础质感即时在本机处理，不需要 API。当前包含：

| 选项 | 适合内容 | 主要效果 |
| --- | --- | --- |
| CCD 2003 | 街拍、聚会、夜景 | 冷绿色偏色、数码颗粒、轻微直闪 |
| 暮色胶片 | 日落、城市、风景 | 暖色高光、青蓝暗部、柔焦和暗角 |
| 二次元暖阳 | 蓝天、夏日、城市和暖光人像 | 金色高光、清透蓝青暗部、轻柔泛光的动画电影感 |
| 铅笔记忆 | 建筑、静物、轮廓清楚的人像 | 黑白线稿、灰阶层次、纸张感 |
| 富士风格·经典负片 | 街拍、旅行、日常 | 暖高光、青绿色阴影、克制饱和度 |
| 富士风格·鲜艳风景 | 山水、蓝天、植物 | 更饱和的蓝天、绿色与暖色光线 |
| 富士风格·柔和人像 | 人像、婚礼、室内自然光 | 低反差、自然肤色、奶油高光 |
| 富士风格·电影低饱和 | 叙事场景、阴天、城市 | 青灰暗部、暖高光、低饱和层次 |

这些是项目内置的近似色彩方案，不是富士官方 LUT，也不声称复制相机内置配方。

### 风格强度

“风格强度”只影响基础质感。数值越低越接近原图，越高则调色、颗粒、柔焦、暗角或线稿效果越明显。暮色胶片同样受该滑杆控制。

创作 Skill 是由模型重新创作，当前不读取这个强度值。

### 相机信息相框

“相机信息相框”属于基础质感功能，不调用 AI。它会在滤镜、水印完成之后包装最终画面；切换到创作 Skill 时，相框控件会自动停用。

当前提供四种状态：

- 关闭：不添加相框；
- 虚化沉浸：原图居中，周围使用同一画面的放大虚化背景，底部居中显示设备信息；
- 白色底栏：照片占据上方区域，下方使用白色信息栏和分栏排版；
- 深色底栏：画面保持铺满，在底部加入深色渐变信息栏。

白色底栏固定使用画面下方 20% 作为信息区，默认文字中心位于底栏内部，不再压到照片区域或越过底边。

导入 JPEG 时，网页会尝试从 EXIF 自动读取：

- 相机或手机品牌；
- 设备型号；
- 原始拍摄时间；
- ISO；
- 快门速度；
- 光圈；
- 焦距。

PNG、WEBP、经过社交平台压缩的照片或已移除 EXIF 的照片通常无法自动读取，可以在相框面板手动填写。

品牌字标支持自动识别，也可以手动选择。相机品牌包括 SONY、Canon、Nikon、FUJIFILM、LEICA、LUMIX、HASSELBLAD、Mamiya、RICOH、PENTAX、OLYMPUS 和 DJI；手机品牌包括 Apple、SAMSUNG、HUAWEI、XIAOMI、OPPO、vivo、Google、ONEPLUS 和 HONOR。

为保持完全本地、避免额外素材依赖与商标素材混用，当前版本使用品牌名称的文字字标，而不是下载或内嵌厂商官方 Logo 图形。品牌名称只用于标注照片拍摄设备，不代表厂商赞助或官方合作。

### 相框精细调节

选择任一相框后，可以继续调整：

- **品牌字标大小**：60%–160%，只改变 SONY、Apple 等品牌字标；
- **型号与参数大小**：60%–160%，同时改变设备型号、拍摄时间及 ISO/快门/光圈/焦距文字；
- **整组文字水平位置**：向左或向右移动全部相框文字；
- **整组文字垂直位置**：向上或向下移动全部相框文字；
- **虚化沉浸原图占比**：50%–86%，调整居中原图在整个画面中所占的宽度和高度，仅选择“虚化沉浸”时可用。

水平、垂直位置采用相对画布百分比。程序会限制最危险的垂直范围，尽量避免文字被移出画布；如果文字过长，Canvas 会自动在给定区域内压缩以保持可见。

---

## 4. 水印、日期、地点与比例

水印只应用于基础质感，不会叠加到 AI Skill 成图上。

当前水印样式：

- 关闭
- 经典双行
- 胶片边码
- 旅行标签
- 极简角标

可以分别开关日期和地点，并输入最多 48 个字符的自定义文字。日期、地点和文字修改后会立即更新本地预览。

比例选项：

- 原图：尽量保持原图方向和比例；
- 3:4：适合明信片、纸刊和社交平台竖图；
- 1:1：适合方形封面和头像式构图。

图片模型只接受有限的标准输出尺寸，因此 AI 模式会把这些比例映射为模型支持的最接近尺寸；最终构图仍由 Skill 提示词控制。

### 基础质感导出画质与分辨率

“基础质感导出”只控制本地滤镜、相框和水印的最终导出尺寸，不影响创作 Skill。默认使用“原片级”：

| 档位 | 基础质感最终导出 |
| --- | --- |
| 标准 | 3:4 为最高 1200×1600；1:1 为最高 1400×1400；原比例最长边最高 1800px |
| 高清 | 3:4 为最高 2400×3200；1:1 为最高 2800×2800；原比例最长边最高 3600px |
| 原片级（默认） | 使用所选比例下可用的最大原始像素，最长边安全限制为 8192px，不主动放大 |

如果原片本身小于目标尺寸，基础质感不会强行放大。比例从原图改为 3:4 或 1:1 时需要裁切，因此“原片级”会使用裁切区域能够提供的最大原始像素，而不是虚构不存在的细节。

基础质感始终导出为 **PNG 无损文件**。页面日常预览仍采用较小画布以保证调节流畅，只有点击“保存到本地”或“下载 PNG”时才执行所选档位的高分辨率渲染。PNG 不会产生 JPEG 式的有损压缩，但调色、裁切、缩放和纸张颗粒属于主动视觉处理，不能理解为原始像素完全未变。

创作 Skill 不显示也不读取上述画质选项。AI 成图会在本地转换为 PNG 保存，不再进行一次 JPEG 式有损压缩；不过模型生成本身会重新绘制画面，最终真实分辨率和细节由图片模型与中转服务决定，网页会以生成后显示的实际像素为准。

---

## 5. 创作 Skill：AI 生成流程

### 5.1 正常操作

1. 导入照片。
2. 点击一个“创作 Skill”。页面会显示 Skill 名称和安装状态。
3. 选择日期、地点和比例。日期与地点会作为可选参考附在提示词后；并非所有 Skill 都会把它们画出来。只有使用基础质感时才需要选择导出画质。
4. 点击“AI 生成预览”。
5. 页面依次显示：
   - 提示词加载成功；
   - 正在请求图片模型；
   - 图片已生成，正在解析；
   - 图片生成成功，已在网页中展示。
6. 检查网页中的成图。
7. 满意后再次点击“保存到本地”，或点击“下载 PNG”。

“下载 PNG”使用浏览器的默认下载目录；“保存到本地”写入本项目的数据目录。

### 5.2 Skill 在网站里怎样才算“已安装”

网站端安装包含两个层次：

- `SKILL.md`：原作者提供的完整 Skill 规则、工作流和限制，供查阅与维护。
- `RUNTIME_PROMPT.md`：网站实际发送给图片模型的运行提示词。服务器在**每次生成时**从 本机数据目录读取，因此修改后下一次生成即可生效，无需重启。

状态检查接口：<http://127.0.0.1:4173/api/skills>

接口中：

- `originalSkillInstalled: true` 表示完整 `SKILL.md` 存在；
- `runtimePromptInstalled: true` 表示网站运行提示词存在；
- `runtimePromptFile` 会显示实际读取路径。

如果运行提示词意外缺失，网站会使用 `D:\PhotoStyleStudio\server.js` 中的简短备用提示词，并在生成任务中把 `promptSource` 标成 `built-in-fallback`。

---

## 6. 已安装 Skill 总表

所有网站 Skill 位于 `D:\PhotoStyleStudioData\skills`。

### 6.1 用户指定的四个 Skill：确认结果

| Skill | 网站状态 | 效果摘要 | 授权提示 |
| --- | --- | --- | --- |
| `gc-minimal-zine-poster-v0-3` | 完整 Skill 与运行提示词均已安装 | 70–90% 留白、小型主体、旧纸、Riso/复印瑕疵和一个高饱和锚点 | MIT |
| `photo-to-monthly-zine-postcard` | 完整 Skill 与运行提示词均已安装，网页已新增“月刊明信片” | 上方完整照片；下方水彩月刊页、文学短句与音乐氛围 | 源仓库采用 MIT；本地子目录未单独附带 LICENSE 文件 |
| `photo-abstract-editorial` | 完整 Skill 与运行提示词均已安装 | 上方忠实照片；下方从照片空间、色彩、节奏提炼的极简记忆面板和 2–5 个英文单词 | 个人学习、研究、非商业使用 |
| `scenes-gathered-zine-v1-3` | 完整 Skill 与运行提示词均已安装 | 真实照片为锚，向外延展大面积抽象插画；撕纸纤维、奶油纸张、单一高饱和结构色 | 个人非商用；商业使用需作者书面许可 |

### 6.2 网站全部 Skill

| 网页名称 | Skill ID | 主要效果 | 来源与授权 |
| --- | --- | --- | --- |
| 纸间记忆 | `photo-abstract-editorial` | 忠实照片 + 极简抽象记忆面板 | 第三方；个人非商用 |
| 极简纸刊 | `gc-minimal-zine-poster-v0-3` | 大留白、小主体、旧纸与单一色锚 | 第三方；MIT |
| 月刊明信片 | `photo-to-monthly-zine-postcard` | 完整照片 + 月刊水彩、文学与音乐气氛 | 第三方；源仓库 MIT |
| 实景拼贴 | `scenes-gathered-zine-v1-3` | 真景为锚、插画成场、撕纸成界 | 第三方；个人非商用 |
| 影像蒸馏 | `scene-distillation-zine-v1-3` | 不保留照片层，把照片语义重构为原创纸刊 | 第三方；个人非商用 |
| 胶带拼贴 | `make-tape-collage` | 半透明和纸胶带、纤维边缘和克制手帐层次 | 第三方；MIT |
| 图章档案 | `make-photo-stamp-archive` | 忠实照片与暖白纸直接拼接，配源图衍生印章 | 第三方；MIT |
| 单色印刷 | `mono-color` | 一至两种油墨、网点、错版和编辑排版 | 第三方；Skill 代码 MIT，示例素材另有说明 |
| 旅行明信片 | `postcard-prompt` | 上方照片、下方彩铅/丝网小画与旧纸留白 | 项目内置模板 |
| 金属徽章 | `metal-badge-prompt` | 主体转金属轮廓、微雕与珐琅填色徽章 | 项目内置模板 |

第三方 Skill 的授权以各目录里的 `LICENSE`、`LICENSE.md`、`ASSET-LICENSE.md` 和原仓库最新说明为准。尤其是标注“个人非商用”的 Skill，不应直接用于商业产品、付费客户项目或商业化分发。

### 6.3 每个 Skill 的具体文件

每个目录至少有以下文件：

```text
D:\PhotoStyleStudioData\skills\<skill-id>\
├─ SKILL.md             # 原作者完整 Skill；项目内置模板则为本项目说明
├─ RUNTIME_PROMPT.md    # 网站实际发送给图片模型的提示词
├─ LICENSE / LICENSE.md # 如果原包提供
├─ references\          # 原包的版式、提示词或风格参考（如果提供）
└─ assets\              # 原包参考素材（如果提供）
```

十个运行提示词的准确位置：

```text
D:\PhotoStyleStudioData\skills\gc-minimal-zine-poster-v0-3\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\photo-to-monthly-zine-postcard\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\photo-abstract-editorial\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\scenes-gathered-zine-v1-3\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\scene-distillation-zine-v1-3\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\make-tape-collage\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\make-photo-stamp-archive\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\mono-color\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\postcard-prompt\RUNTIME_PROMPT.md
D:\PhotoStyleStudioData\skills\metal-badge-prompt\RUNTIME_PROMPT.md
```

### 6.4 在 Codex 中直接对照使用

网站中的十个 Skill 也已安装到当前 Windows 用户的 Codex 个人 Skill 目录：

```text
C:\Users\RR\.codex\skills\<skill-id>\
```

可以在新消息中附上同一张原图，并用 `$skill-id` 明确点名。例如：

```text
使用 $gc-minimal-zine-poster-v0-3 处理这张照片，保持原图主体可辨认。
使用 $photo-abstract-editorial 处理这张照片。
使用 $postcard-prompt 把这张照片制作成旅行明信片，日期为 2026.09.30，地点为 SHANGHAI。
```

Codex 端当前安装的 ID 与网站一一对应：

```text
gc-minimal-zine-poster-v0-3
photo-to-monthly-zine-postcard
photo-abstract-editorial
scenes-gathered-zine-v1-3
scene-distillation-zine-v1-3
make-tape-collage
make-photo-stamp-archive
mono-color
postcard-prompt
metal-badge-prompt
```

为了公平比较，建议网页端和 Codex 端使用同一张原图、同一日期/地点，并且第一轮不要补充额外审美指令。网站端会把 `RUNTIME_PROMPT.md` 直接交给已配置的图片模型；Codex 端会读取完整 `SKILL.md`，按其中的工作流分析图片并调用可用的生图能力，因此构图、文字处理、迭代方式和结果可能不同。这种差异正是对照测试要观察的内容。

新安装的个人 Skill 从下一条 Codex 消息开始可被发现；如果界面没有立即显示 `$skill-id`，新建一个 Codex 对话即可刷新 Skill 清单。

### 6.5 创作 Skill 的悬停示例

鼠标移到任意创作 Skill 卡片上时，网页会弹出“示例原图 → 生成效果”对照框。全部预览素材统一存放在：

```text
D:\PhotoStyleStudioData\skill-previews
```

每个 Skill 有一个同名子文件夹。放入 `before.jpg` 作为示例原图、`after.jpg` 作为生成图，按 F5 刷新网页后就会自动出现。也接受 `.jpeg`、`.png`、`.webp`；图片会完整缩放显示，不会被裁切。

例如极简纸刊使用：

```text
D:\PhotoStyleStudioData\skill-previews\gc-minimal-zine-poster-v0-3\before.jpg
D:\PhotoStyleStudioData\skill-previews\gc-minimal-zine-poster-v0-3\after.jpg
```

十个子文件夹已经建立。完整名称对照和注意事项见 `D:\PhotoStyleStudioData\skill-previews\README.md`。如果缺少其中一张，悬停框会直接显示需要补充的文件名。

### 月刊明信片的当前限制

原版 `photo-to-monthly-zine-postcard` 工作流要求先研究并核实与照片匹配的文学作品和歌曲。当前网站的预设路径直接调用图片模型，不进行联网查证，因此运行提示词会要求模型生成**原创文学短句和音乐氛围标签**，并禁止伪造名人引文、书名、歌名或作者。这能保持版式和气氛，但还不是带可靠出处的自动文化策展。以后若加入文字模型检索与来源核验，可再启用完整策展流程。

---

## 7. API 配置

### 推荐：直接在网页中配置

滚动到左侧设置栏最下方的“AI 接口设置”，填写接口地址、图片模型 Key 和图片模型名称，然后点击“保存 API 配置”。保存后立即生效，不需要打开文件或重启服务。

为了保护密钥：

- 页面不会回显已经保存的完整 Key；
- Key 输入框留空时会保留原值；
- 密钥只发送给本机 `127.0.0.1` 服务并写入本机配置文件；
- `PhotoStyleStudioData` 不属于 Git 仓库，仓库的 `.gitignore` 也排除了常见密钥文件。

### 配置文件位置

配置文件：

`D:\PhotoStyleStudioData\config\relay.env`

推荐格式：

```dotenv
RELAY_BASE_URL=https://usa0.top/v1
TEXT_API_KEY=sk-可选的文字密钥
IMAGE_API_KEY=sk-生图密钥
TEXT_MODEL=gpt-5.6-sol
IMAGE_MODEL=gpt-image-2.5
```

### 需要几个 Key

- **当前预设 Skill 生成只需要一枚可用的 `IMAGE_API_KEY`。** 它必须属于支持图片编辑/参考图输入的生图分组。
- `TEXT_API_KEY` 和 `gpt-5.6-sol` 目前只是为未来的自动文案策划预留，当前预设 Skill 不调用它。
- 如果中转站把文字模型与图片模型放在不同分组，通常要分别创建 Key；但只使用当前网页生图功能时，先配置图片 Key 即可。
- `gpt-5.6-sol` 是文字/推理模型，不能代替图片模型直接产出最终图片。

页面顶部的 API 状态按钮会自动滚动到配置区域。不要把 Key 写进前端代码、截图或发送到聊天中。

### 模型选择

当前代码使用 OpenAI 兼容的 `/images/edits` 接口，所选模型必须同时支持：

1. 图片输入；
2. 提示词控制；
3. 返回图片或可下载图片地址；
4. 标准尺寸参数。

中转站给模型起的名称和分组可能变化。如果 `gpt-image-2.5` 返回“模型不存在”或 403，应在中转站模型市场确认准确模型名以及 Key 所属分组，再修改 `IMAGE_MODEL`。

---

## 8. 文件和数据目录

### 统一文件名规则

无论使用“保存到本地”还是“下载 PNG”，生成图片统一使用：

```text
原始图片名-模式与所选效果-编辑时间.png
```

示例：

```text
DSC0123-基础质感-暮色胶片-20260930-153012.png
IMG_8866-Skill-极简纸刊-20260930-153245.png
```

其中编辑时间采用本机时间，格式为 `YYYYMMDD-HHmmss`。保存原图副本时使用：

```text
原始图片名-原图-编辑时间.原扩展名
```

该规则从本版本开始应用；为避免破坏既有作品记录，升级前已经保存的历史文件不会自动改名。

| 路径 | 内容 |
| --- | --- |
| `D:\PhotoStyleStudio` | 程序代码和启动脚本 |
| `D:\PhotoStyleStudio\public` | 网页界面、样式和浏览器端处理代码 |
| `D:\PhotoStyleStudio\resources\skills` | 可随 Git 同步的十个网站运行提示词 |
| `D:\PhotoStyleStudio\docs` | 可随 Git 同步的使用说明书 |
| `D:\PhotoStyleStudioData\uploads` | 点击保存后归档的原图 |
| `D:\PhotoStyleStudioData\outputs` | 保存到本地的最终 PNG |
| `D:\PhotoStyleStudioData\projects` | 每次保存对应的 JSON 记录 |
| `D:\PhotoStyleStudioData\skills` | 完整 Skill、运行提示词、参考资料和授权文件 |
| `D:\PhotoStyleStudioData\config` | API 配置文件 |
| `D:\PhotoStyleStudioData\logs` | AI 和服务器日志 |
| `D:\PhotoStyleStudioData\cache` | 临时请求与处理文件，正常完成后会清理 |
| `D:\PhotoStyleStudioData\models` | 本地主体分割模型文件；当前页面不依赖该功能 |

页面右上角的“作品记录”读取最近 12 条 `projects` 记录，并展示相应的 `outputs` 成图。

---

## 9. 日志与生成阶段

主要日志：

- `D:\PhotoStyleStudioData\logs\ai-generation.log`
- `D:\PhotoStyleStudioData\logs\server-output.log`
- `D:\PhotoStyleStudioData\logs\server-error.log`

如果主 AI 日志因占用或权限原因不可写，服务器会尝试写入按日期命名的备用文件：

`D:\PhotoStyleStudioData\logs\ai-generation-YYYY-MM-DD.log`

AI 日志使用一行一条 JSON，常见阶段：

| 阶段 | 含义 |
| --- | --- |
| `prompt_ready` | 已从本机数据目录加载运行提示词并创建任务 |
| `generating` | 正在请求图片模型 |
| `processing` | 模型已响应，正在解析或下载图片 |
| `completed` | 成图已发回网页预览 |
| `failed` | 任务失败，`message` 中有原因 |

日志记录任务编号、Skill、提示词来源、模型、尺寸、耗时、上游状态码和错误，不记录 API Key 或图片内容。

---

## 10. 常见问题

### 网页打不开或提示无法连接

先双击 `D:\PhotoStyleStudio\start-local.cmd`。如果仍打不开，检查：

`D:\PhotoStyleStudioData\logs\server-error.log`

也可访问健康检查：<http://127.0.0.1:4173/api/health>。看到 `"ok": true` 说明本地服务正常。

### 修改代码或新增 Skill 后页面没有变化

- 修改网页代码：重启服务并按 `Ctrl + F5` 强制刷新。
- 只修改 `RUNTIME_PROMPT.md`：下一次 AI 生成会直接读取新文本，通常无需重启。
- 检查 <http://127.0.0.1:4173/api/skills> 是否显示该 Skill 的两个安装字段为 `true`。

### 生成转一会儿就没有反应

页面现在会轮询任务并持续显示阶段与耗时。图片生成通常比文字回复慢，几十秒到数分钟都可能正常；网页最长等待约 11 分钟，服务端单次接口超时为 10 分钟。

若状态停止，先记下网页中的任务编号，再在 `ai-generation.log` 搜索该编号。

### `EPERM: operation not permitted, open '...ai-generation.log'`

通常表示日志文件被其他程序独占、被安全软件拦截或目录权限异常。当前服务器已加入备用日志机制：主文件不可写时会尝试写同目录的日期日志，日志错误本身不应再中止生图。

如仍出现：

1. 关闭正在锁定该日志的编辑器或同步软件；
2. 确认 `D:\PhotoStyleStudioData\logs` 可写；
3. 重启纸间实验室；
4. 查看 `server-error.log`。

### 401

API Key 无效、被删除或复制不完整。重新创建并粘贴完整密钥。

### 403

Key 所在分组没有目标图片模型权限。为“GPT 生图专用”或对应图片分组单独创建 Key，并确认 `IMAGE_MODEL` 名称匹配。

### 429

可能是余额不足、账户配额耗尽或请求频率过高。查看中转站余额与账单；如果余额正常，等待一分钟后重试。

### 模型已响应但没有图片

说明中转站的返回格式与当前解析器不兼容，或者该模型并不支持 `/images/edits`。检查模型市场文档并更换兼容图片编辑接口的模型。

### AI 成图中的文字不准确

这是图片模型的常见限制。Skill 已尽量减少长文本，并禁止伪造引文和署名。需要完全准确的日期、地点或说明文字时，优先使用基础质感的本地水印；它由浏览器绘制，文字更可靠。

### AI 图已经生成，为什么 本机数据目录里没有

这是正常设计：AI 成图先显示在网页，不自动保存。请在确认满意后再点一次“保存到本地”。

### 保存到本地与下载 PNG 有什么区别

- 保存到本地：同时写入成图、原图副本和项目 JSON，出现在“作品记录”中。
- 下载 PNG：只让浏览器下载当前成图，不建立项目记录。

两种方式都使用“原始图片名-模式与所选效果-编辑时间”的统一命名规则。

---

## 11. 维护和修改 Skill

### 只调整网站生成效果

编辑对应目录中的 `RUNTIME_PROMPT.md`。这份文件是图片模型真正收到的 Skill 风格说明，适合调整构图、保真程度、文字数量、纸张材质、颜色和禁止项。

### 查看原作者完整工作流

打开同目录 `SKILL.md` 以及它引用的 `references`。这些文件用于理解原始设计，不会被服务器逐字发送给图片模型。

### 新增一个网站 Skill

当前版本需要同时完成四处：

1. 在 `D:\PhotoStyleStudio\resources\skills\<新 ID>` 建立可随 Git 同步的 `RUNTIME_PROMPT.md`，并复制到 `D:\PhotoStyleStudioData\skills\<新 ID>`；如需保留原始完整工作流，可在数据目录中继续放置 `SKILL.md`；
2. 在 `D:\PhotoStyleStudio\server.js` 的 `FALLBACK_SKILL_PROMPTS` 增加 ID 和备用提示词；
3. 在 `D:\PhotoStyleStudio\public\app.js` 的 `skills` 增加名称、描述和授权状态；
4. 在 `D:\PhotoStyleStudio\public\index.html` 增加 Skill 卡片。

然后重启服务、强制刷新页面，并通过 `/api/skills` 验证。

### 不要直接做的事

- 不要把 API Key 写入 `public` 目录。
- 不要删除第三方 Skill 的授权文件或作者信息。
- 不要把个人非商用 Skill 的产物直接用于商业交付而不确认授权。
- 不要把 `SKILL.md` 中面向其他 Agent 的工作流文本当作本网站的系统指令；本网站只读取明确的 `RUNTIME_PROMPT.md`。

---

## 12. 当前版本边界

- 基础质感是 Canvas 色彩与纹理模拟，不等同于相机厂商官方 LUT。
- AI Skill 的效果受输入照片、模型版本、中转站实现和随机性影响，同一照片重复生成可能不同。
- 图片模型不擅长大量精确文字；日期地点需要可靠时使用本地水印。
- 月刊明信片目前完成版式与气氛创作，但不会联网核实文学和歌曲出处。
- 当前网页不需要手动抠图；Skill 是否重绘、保留或舍弃照片主体，由各自运行提示词决定。
- EXIF 自动读取目前针对 JPEG；没有 EXIF 或格式不支持时需要手动填写相框信息。
- 品牌字标为本地文字排版，不是厂商提供的官方矢量 Logo。

今后每次补充网页功能，都应在同一次修改中同步更新本说明书，并修改页首版本说明。

如要诊断一次具体失败，最有用的信息是：页面显示的任务编号、选择的 Skill、发生时间，以及 `ai-generation.log` 中对应的几行记录。不要提供 API Key。
