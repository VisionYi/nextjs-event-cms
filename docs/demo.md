# 展示與驗收

## 操作截圖

| 畫面 | 觀察重點 |
| --- | --- |
| [活動首頁](homepage.png) | 公開活動、導覽及精選內容。 |
| [活動詳情](activity.png) | 活動內容、相簿及頁尾。 |
| [TinyMCE](editor.png) | 管理員以工具列編排活動紀實並存稿。 |
| [活動找不到](not-found.png) | 草稿網址回 HTTP 404，仍可從導覽回首頁。 |
| [權限不足](forbidden.png) | 一般會員仍可使用共用導航與返回首頁。 |

![後台的 TinyMCE 文章編輯器](editor.png)

![活動 404 頁保留導覽與頁尾](not-found.png)

![一般會員的後台權限頁](forbidden.png)

[瀏覽器測試](../tests/e2e/cms.spec.ts) · [交易與角色測試](../tests/integration/cms.integration.ts)

## 重現驗收

```sh
npm run lint
npm run typecheck
npm test
make db-test
npm run test:auth
npm run test:oauth
npm run test:ports
npm run test:cms
npm run test:photos
npm run test:featured
npm run test:comments
npm run build
npx playwright install chromium
npm run test:e2e
```

資料庫測試使用 `event_cms_test`。Playwright 一次一個 worker，以 3210 開網站及隔離媒體目錄。Google OAuth callback 由測試模擬。設定 `CAPTURE_PORTFOLIO=1` 後執行 `npm run test:e2e -- tests/e2e/cms.spec.ts`，可將實際操作畫面擷取到測試輸出目錄的 `screenshots/`。

若本機已裝 Chrome，也可以將 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 設為 Chrome 執行檔的絕對路徑，再執行 `npm run test:e2e`。

## 兩個練習

啟動方式和驗證指令集中在 [labs 練習索引](../labs/README.md)。可分別進入 [PostgreSQL 練習](../labs/postgres-sql-practice/README.md)和 [Next.js 活動 API](../labs/nextjs-event-api/README.md)。

## 面試文章素材

- 從草稿到公開頁。引用架構圖、HTTP 404 與操作截圖中的發布流程。
- 兩個管理員同時編輯。引用版本檢查、資料列鎖與稽核回滾測試。
- 把相簿收斂到單一資料表。引用 schema、照片順序及縮圖測試。這個公開版從乾淨資料庫建起，原站的私有資料搬移另屬原專案。
