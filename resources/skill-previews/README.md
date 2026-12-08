# 创作 Skill 悬停预览素材

这里统一存放“纸间实验室”网页中各个创作 Skill 的前后对照图片。

## 放置规则

每个 Skill 已建立一个同名文件夹。在对应文件夹中放入：

- `before.jpg`：示例原图
- `after.jpg`：使用该 Skill 得到的生成图

也支持 `.jpeg`、`.png` 和 `.webp`，例如 `before.png` 与 `after.webp`。同一种图片不要同时放多个扩展名；如果存在多个，网站按 JPG、JPEG、PNG、WEBP 的顺序读取。

图片不要求同尺寸或同比例，网页会完整缩放到悬停预览框中，不会裁切。替换或新增图片后按 F5 刷新网页即可，不需要修改代码。

## 文件夹与网页名称

| 网页名称 | 文件夹 |
| --- | --- |
| 纸间记忆 | `photo-abstract-editorial` |
| 极简纸刊 | `gc-minimal-zine-poster-v0-3` |
| 月刊明信片 | `photo-to-monthly-zine-postcard` |
| 实景拼贴 | `scenes-gathered-zine-v1-3` |
| 影像蒸馏 | `scene-distillation-zine-v1-3` |
| 胶带拼贴 | `make-tape-collage` |
| 图章档案 | `make-photo-stamp-archive` |
| 单色印刷 | `mono-color` |
| 旅行明信片 | `postcard-prompt` |
| 彩铅记忆 | `pencil-memory-postcard` |
| 彩铅记忆2（最初备份恢复版） | `pencil-memory-postcard-2` |
| 金属徽章 | `metal-badge-prompt` |

例如“极简纸刊”的完整路径是：

```text
D:\PhotoStyleStudioData\skill-previews\gc-minimal-zine-poster-v0-3\before.jpg
D:\PhotoStyleStudioData\skill-previews\gc-minimal-zine-poster-v0-3\after.jpg
```

如果缺少其中一张，悬停界面会保留该位置并显示应该补充的文件名。
