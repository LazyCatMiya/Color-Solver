# Colormatching Solver（色彩配方求解器）

針對網頁遊戲 [Colormatching](https://colormixing.aoidevlab.workers.dev/match/) 公開前端邏輯分析實作的獨立色彩配方求解器，包含：

- **`index.html`**：純前端單頁網頁版（無需後端，可直接部署至 GitHub Pages 或雙擊開啟）。
- **`solver/`**：TypeScript + Lodash 函式式核心求解器（CLI / 函式庫）。

## 核心混色與評分模型

- **混色公式**：82% 吸光度幾何平均（下限 `0.02`）＋ 18% 線性 RGB 平均。
- **倒掉一半（½ Toss half）**：將盤面所有現有顏料份數乘以 `0.5`（總份數上限 `10`）。
- **評分公式**：目標與混色結果皆先量化為 8-bit HEX 後計算 CIE $L^*a^*b^*$ $\Delta E_{76}$：
  `score = clamp(round(100 - 0.95 * ΔE), 0, 100)`；唯有 HEX 完全相等才會給 `100%`。

## 網頁版功能

- 輸入任意 HEX 色碼或使用快速色票
- 支援切換：全部（基礎 9 色）、自選題目專屬盤（`pickPaints`）、夏/秋固定 9 色、自訂 9 色
- 支援盤面現有顏料累加與 `½ 倒掉一半` 中途求解
- 預設只顯示高分份數與規則式解題思路，可切換展開詳細操作步驟

## 本機執行 TypeScript 求解器

```bash
cd solver
npm install
npx tsc --noEmit
npx tsx src/index.ts
```

## 部署到 GitHub Pages

1. 建立新的 GitHub Repository 並推送此專案內容。
2. 到 Repository 的 **Settings → Pages**。
3. **Source** 選擇 `Deploy from a branch`，分支選 `main`、資料夾選 `/ (root)` 後儲存。
4. 等待數十秒即可透過 `https://<你的帳號>.github.io/<repo名稱>/` 開啟網頁版。

> 本專案僅供個人學習與研究使用，未包含原網站美術素材，亦不會提交任何資料至原網站伺服器。
