# Watermark Studio

[![tests](https://github.com/WHJDE/watermark-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/WHJDE/watermark-studio/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**在浏览器里批量给图片加文字水印的纯前端工具。** 拖入多张图片，实时调整水印样式与压缩参数，一键打包 ZIP 下载。图片只在本地内存里处理，**不会上传到任何服务器**。

**在线试用：https://whjde.github.io/watermark-studio/**

![Watermark Studio 界面：左侧水印参数，右侧实时预览与打包下载](docs/screenshot.png)

> **English summary**: A dependency-free, client-side tool for batch-watermarking images: live Canvas preview, tiled or single watermark, export compression, one-click ZIP download (hand-rolled ZIP writer), nothing ever leaves the browser.

## 功能

- **批量处理**：一次拖入多张 JPG / PNG / WebP，自动逐张渲染预览
- **水印样式**：文字、字号（12–120px）、颜色、不透明度、旋转角度（±90°）
- **两种排布**：整图平铺（防裁切搬运）或单点放置（左上 / 右上 / 左下 / 右下 / 居中）
- **自动描边**：文字带半透明黑边，浅色背景上依然清晰
- **导出控制**：JPG / PNG / WebP、最长边缩放（保持原尺寸 / 1920 / 1280 / 800）、压缩质量
- **实时预览**：左侧参数一改，右侧所有卡片重新渲染
- **一键打包**：所有成品放进一个 ZIP 下载，重名文件自动加序号
- **零依赖、零构建**：三个静态文件，丢到任何静态托管都能跑

## 使用

直接双击 `index.html` 即可使用（无需联网）。也可以在项目目录起一个本地服务：

```bash
python -m http.server 8000
# 打开 http://localhost:8000
```

1. 把图片拖进虚线区域，或点击区域选择文件
2. 在左侧调整水印文字、字号、透明度、旋转、平铺与输出格式
3. 单张点卡片上的「下载」，或点「打包下载 ZIP」拿全部成品
4. 想先看看效果？点「没有图片？加载示例图试试」，会载入 `demo/` 下的两张示例图

## 实现要点

- **水印绘制**：`app.js` 里用 Canvas 2D，按缩放后的尺寸 `drawImage`，再 `translate + rotate` 逐点 `strokeText / fillText`；平铺时把坐标网格以图片中心为原点旋转铺开，覆盖整张对角线范围
- **导出**：`canvas.toBlob(type, quality)` 直接得到目标格式，JPG 先铺白底避免透明区域变黑
- **ZIP 打包**：`zip.js` 是手写的 ~80 行 store-only（不压缩）ZIP 写入器——本地文件头 + 中央目录 + EOCD，带 CRC-32 与 UTF-8 文件名标志位；图片本身已压缩，不再二次压缩几乎没有体积损失，也省掉了 JSZip 这类依赖
- **内存管理**：重渲染与移除图片时 `URL.revokeObjectURL` 释放旧的 Blob URL

## 目录结构

```
watermark-studio/
├── index.html      # 页面结构
├── styles.css      # 样式（响应式：窄屏改为上下布局）
├── app.js          # 状态管理、Canvas 渲染、下载与 ZIP 打包
├── zip.js          # 无依赖 ZIP 写入器
└── demo/           # 两张程序生成的示例图
```

## 部署到 GitHub Pages

```bash
git init && git add . && git commit -m "feat: watermark studio"
git remote add origin https://github.com/<你的用户名>/watermark-studio.git
git push -u origin main
```

推送后在仓库 **Settings → Pages** 里把 Source 设为 `main` 分支根目录，约 1 分钟后即可通过 `https://<你的用户名>.github.io/watermark-studio/` 访问。

## 浏览器兼容

Chrome / Edge / Firefox / Safari 近两年的版本均可（依赖 `canvas.toBlob`、`Blob.arrayBuffer`、`File` 构造函数）。移动端可浏览但拖拽体验以桌面为主。

## License

MIT
