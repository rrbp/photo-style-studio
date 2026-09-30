# 纸间 Photo Style Studio

纸间是一个本地运行的照片风格化网页工具。基础质感在浏览器中处理；选择创作 Skill 时，网页会把最长边 2048px 的参考图发送给已配置的图片模型。

## 目录结构

项目采用“程序与私人数据分离”的结构，适合提交到 GitHub 私有仓库：

```text
PhotoStyleStudio/          # Git 仓库：程序、文档、可移植 Skill 提示词
PhotoStyleStudioData/      # 不进入 Git：API Key、原片、成图、日志、模型
```

默认数据目录始终位于项目文件夹的同级位置。比如项目在 `D:\PhotoStyleStudio`，数据目录就是 `D:\PhotoStyleStudioData`；克隆到其他盘符时会自动跟随。

完整说明书位于 [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md)。运行时也会在本机数据目录保留一份。

## 新电脑第一次运行

需要安装：

- Node.js 18 或更高版本；
- Python 3.11 或 3.12；
- Git（用于克隆与同步）。

完成克隆后：

1. 双击 `setup-local.cmd`，创建数据目录、Python 虚拟环境并安装依赖；
2. 双击 `start-local.cmd`；
3. 浏览器打开 <http://127.0.0.1:4173>；
4. 滚动到左侧面板最下方的“AI 接口设置”，直接填写并保存 API Key。

已经初始化过的电脑以后只需双击 `start-local.cmd`。

## API 配置

API 配置可直接在网页底部完成，保存后立即生效，不需要打开配置文件或重启服务。

实际密钥只写入：

```text
PhotoStyleStudioData\config\relay.env
```

服务端不会把完整密钥返回给浏览器，Git 忽略规则也会排除运行配置。不要把数据目录、密钥截图或密钥文本提交到仓库。

## Git 同步边界

仓库会包含：

- 网页和本地服务代码；
- 启动、初始化脚本与依赖清单；
- 网站实际使用的十个 `RUNTIME_PROMPT.md`；
- Skill 示例图目录规范；
- 使用说明书。

仓库不会包含：

- API Key；
- `.venv`；
- 用户原片和生成结果；
- 日志、缓存和项目历史；
- 约 42MB 的本地主体分割模型；
- 数据目录中完整的第三方 Skill 素材包。

## 常用命令

```powershell
# 启动
npm start

# 检查待提交内容
git status

# 获取其他电脑上的更新
git pull
```

## 隐私与实现说明

- 本地滤镜、相框、水印和无损 PNG 导出不会调用外部图片模型。
- 创作 Skill 会向配置的中转接口发送压缩参考图。
- AI 成图先在网页展示，只有确认后点击“保存到本地”才会写入数据目录。
- 本项目为独立实现，不包含、复制或反编译 Kapi 的专有滤镜、模型和素材。
