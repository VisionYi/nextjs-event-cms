# 展示與成果

## 一分鐘看活動怎麼發布

1. **訪客找活動。** 從首頁搜尋或篩選活動，點進詳情看文章、相簿和留言。[活動首頁](homepage.png) · [活動詳情](activity.png)
2. **管理員編輯草稿。** 在後台用 TinyMCE 寫活動紀實並存成草稿。活動清單會分別標示草稿與已發布的活動，訪客直接開草稿網址會收到 HTTP 404。[編輯器](editor.png) · [後台活動清單](admin-events.png) · [公開 404 頁](not-found.png)
3. **發布後回前台驗證。** 管理員按「活動發布」，訪客再開同一個活動網址就能看到文章。下架後，同一個網址再次回 HTTP 404。這段 `404 → 200 → 404` 可用[瀏覽器測試](../tests/e2e/cms.spec.ts)重現。

## 操作截圖

| 畫面 | 觀察重點 |
| --- | --- |
| [活動首頁](homepage.png) | 公開活動、導覽及精選內容。 |
| [活動詳情](activity.png) | 活動內容、相簿及頁尾。 |
| [後台活動清單](admin-events.png) | 新存檔的草稿和已發布的活動同時出現在清單。 |
| [TinyMCE](editor.png) | 管理員在 TinyMCE 裡排版文章，再存成草稿。 |
| [活動找不到](not-found.png) | 草稿網址回 HTTP 404，仍可從導覽回首頁。 |
| [權限不足](forbidden.png) | 一般會員打開管理頁會看到權限提示，也可以從導覽列回首頁。 |

![活動首頁與精選內容](homepage.png)

![活動詳情與相簿](activity.png)

![後台活動清單中的草稿與已發布狀態](admin-events.png)

![後台的 TinyMCE 文章編輯器](editor.png)

![活動 404 頁保留導覽與頁尾](not-found.png)

![一般會員的後台權限頁](forbidden.png)

[瀏覽器測試](../tests/e2e/cms.spec.ts) · [交易與角色測試](../tests/integration/cms.integration.ts)

## 本機資料庫與測試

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

資料庫測試用 `event_cms_test`。Playwright 用一個 worker 在 3210 port 啟動網站，媒體另外放在測試目錄。Google OAuth callback 由測試模擬。

要重拍截圖，設定 `CAPTURE_PORTFOLIO=1` 後跑 `npm run test:e2e -- tests/e2e/cms.spec.ts`，圖片會出現在測試輸出目錄的 `screenshots/`。

若本機已裝 Chrome，也可以將 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 設為 Chrome 執行檔的絕對路徑，再執行 `npm run test:e2e`。

## 兩個練習

啟動方式和驗證指令集中在 [labs 練習索引](../labs/README.md)。可分別進入 [PostgreSQL 練習](../labs/postgres-sql-practice/README.md)和 [Next.js 活動 API](../labs/nextjs-event-api/README.md)。

## 未來的文章素材

- 用架構圖和截圖走一遍發布流程，說明為什麼草稿網址會回 HTTP 404。
- 用兩位管理員同時編輯的例子，說明版本檢查、資料列鎖和操作紀錄的回滾測試。
- 說明相簿怎麼用一張表管理照片，再看排序和縮圖測試。這個公開版從空白資料庫建起，原站的私有資料搬移留在原專案處理。
