# 前端 Design Tokens

這份規格取自原回憶錄前端流程的 Design System 章節，並以公開作品目前的 Light 主題實作校對。修改共用色彩或尺寸時，從 [design-tokens.css](../src/styles/design-tokens.css) 查起。

```text
design-tokens.css  定義色彩、尺寸、字體、圓角與陰影
        ↓
globals.css       用 Tailwind 4 的 @theme inline 映射共用值
        ↓
base.css / UI 元件 / 頁面樣式  套用到實際畫面
```

對應檔案為 [Tailwind 映射](../src/styles/globals.css)、[基礎樣式](../src/styles/base.css)與[共用 UI 元件](../src/components/ui/)。

## 色彩與使用方式

| Token | 值 | 用途 |
| --- | --- | --- |
| `--gray-50`、`--gray-900` | `#F8F9FF`、`#0D1C2F` | 頁面底色、主要文字 |
| `--primary-100` | `#E1ECFF` | Secondary 的淡藍底、Ghost 滑鼠移入時的底色 |
| `--primary-400`、`--primary-500` | `#1769AA`、`#005087` | Primary 底色與移入狀態。Switch 開啟用 400，鍵盤焦點用 500 |
| `--orange-500`、`--orange-600` | `#FC9430`、`#F28213` | Highlight 的橘底與移入狀態，搭配白字 |
| `--success-100`、`--success-500` | `#DCEEE0`、`#1F6039` | 成功 Badge 的底色和文字 |
| `--warning-100`、`--warning-800` | `#FFDFC2`、`#4F2800` | 警示 Badge 的底色和文字 |
| `--warning-500` | `#FFD23C` | 精選星號。Tailwind 的 `yellow-500` 也指向這個值 |
| `--error-100`、`--error-200`、`--error-500`、`--error-700` | `#FFDAD6`、`#FDD1D2`、`#C72C2C`、`#93000A` | 淡紅底、刪除按鈕移入、錯誤欄位邊框／刪除按鈕文字、錯誤 Badge 文字 |

頁面 CSS 直接引用 `var(--gray-50)`，元件可用 `text-gray-700` 或 `hover:bg-primary-500`。同一個共用色值集中定義，新增色階時先確認既有 token 能否使用。

## 排版與尺寸

| 項目 | 目前規格 |
| --- | --- |
| 字體與正文 | `Plus Jakarta Sans`、`Noto Sans TC`，再回退到系統字體。正文 16 px |
| 基礎標題 | H1 為 32 px、H2 為 24 px。從 768 px 起分別為 48 px、32 px，標題字重 700 |
| 預設表單控制項 | 高 32 px，左右內距 10 px，上下 4 px。大型按鈕高 40 px |
| 多行輸入 | 預設最小高度 96 px，可垂直調整。`compact` 版取消最小高度 |
| 圓角 | 控制項 8 px、卡片 16 px、大區塊 24 px、膠囊 9999 px |
| 內容寬度 | 共用 `.page` 容器上限 1280 px。每側邊距由 20 px 起，在 768 px 和 1024 px 分別調整為 24 px、32 px |
| 陰影 | `--shadow-thumb`、`--shadow-hero`、`--shadow-card` 分別用於開關滑塊、主視覺和卡片 |

## 元件與驗收

- [Button](../src/components/ui/button.tsx) 與 [Badge](../src/components/ui/badge.tsx) 使用 Regular（400）。「查看活動」用 Ghost，頁首與首頁主視覺的「探索活動」用 Highlight。Secondary 移入時變藍底白字。Destructive 用淡紅底，移入時加深。需要膠囊外形時用 `rounded`，純圖示按鈕用 `size="icon"` 並提供可讀的 `aria-label`。
- [共用欄位樣式](../src/components/ui/field-styles.ts) 處理停用與錯誤外觀。有欄位錯誤時用 `aria-invalid` 標記，並用 `aria-describedby` 連到說明。鍵盤焦點與減少動態效果設定由基礎樣式處理。
- 活動文章前台和 TinyMCE 共用 [article-content.css](../public/article-content.css)。控制項樣式放在共用元件，活動卡、相簿及媒體覆層的版面由各自的頁面樣式負責。
- 調整 token 時一起檢查一般、移入、鍵盤焦點、停用與錯誤狀態，以及文字與底色的對比。[Design System 瀏覽器測試](../tests/e2e/design-system.spec.ts)涵蓋 390、768、1440 px 下的部分共用樣式和欄位狀態。執行方式見[重現驗收](demo.md#重現驗收)。
