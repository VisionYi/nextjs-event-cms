# 展示與成果

## 一分鐘看活動怎麼發布

1. **訪客找活動。** 從首頁搜尋或篩選活動，點進詳情看文章、相簿和留言。[活動首頁](Screenshot/homepage.png) · [活動詳情](Screenshot/activity.png)
2. **管理員編輯草稿。** 在後台用 TinyMCE 寫活動紀實並存成草稿。後台清單會標出哪些活動是草稿、哪些已發布。訪客直接開草稿的網址時，網站會回傳 HTTP 404。[編輯器](Screenshot/editor.png) · [後台活動清單](Screenshot/admin-events.png) · [公開 404 頁](Screenshot/not-found.png)
3. **發布後回前台驗證。** 管理員按「活動發布」後，訪客打開原本的網址就能看到文章。活動下架後，這個網址會再回傳 HTTP 404。整段 `404 → 200 → 404` 流程可以用[瀏覽器測試](../tests/e2e/cms.spec.ts)重現。

## 操作截圖

| 畫面 | 觀察重點 |
| --- | --- |
| [活動首頁](Screenshot/homepage.png) | 公開活動、導覽及精選內容。 |
| [活動詳情](Screenshot/activity.png) | 活動內容、相簿及頁尾。 |
| [後台活動清單](Screenshot/admin-events.png) | 清單同時列出剛存好的草稿和已發布的活動。 |
| [CMS 後台活動編輯](Screenshot/admin-event-edit.png) | 同一頁可修改活動基本資料、預覽或替換封面、編輯內文與時間軸。已發布的活動儲存後會立即更新公開內容，也可從此頁下架。 |
| [TinyMCE](Screenshot/editor.png) | 管理員在 TinyMCE 裡排版文章，再存成草稿。 |
| [活動找不到](Screenshot/not-found.png) | 草稿網址回 HTTP 404，仍可從導覽回首頁。 |
| [權限不足](Screenshot/forbidden.png) | 一般會員打開管理頁會看到權限提示，也可以從導覽列回首頁。 |

![活動首頁與精選內容](Screenshot/homepage.png)

![活動詳情與相簿](Screenshot/activity.png)

![後台活動清單中的草稿與已發布狀態](Screenshot/admin-events.png)

![CMS 後台活動編輯畫面，包含活動基本資料、封面預覽、TinyMCE 與時間軸](Screenshot/admin-event-edit.png)

![後台的 TinyMCE 文章編輯器](Screenshot/editor.png)

![活動 404 頁保留導覽與頁尾](Screenshot/not-found.png)

![一般會員的後台權限頁](Screenshot/forbidden.png)

[瀏覽器測試](../tests/e2e/cms.spec.ts) · [交易與角色測試](../tests/integration/cms.integration.ts)

## 本機資料庫與測試

```sh
npm run lint
npm run typecheck
npm test
make db-test
npm run test:auth
npm run test:oauth
npm run test:cms
npm run test:photos
npm run test:featured
npm run test:comments
npm run build
npx playwright install chromium
npm run test:e2e
```

測試固定使用 `event_cms_test` 資料庫，從 `.env.local` 讀取本機 PostgreSQL 的位址和帳密。Playwright 使用一個 worker，網站在 `3210` 埠啟動，媒體檔案另存於測試目錄。測試會模擬 Google OAuth callback。

## 兩個練習

啟動方式和驗證指令集中在 [labs 練習索引](../labs/README.md)。可分別進入 [PostgreSQL 練習](../labs/postgres-sql-practice/README.md)和 [Next.js 活動 API](../labs/nextjs-event-api/README.md)。

## 未來的文章素材

- 用架構圖和截圖走一遍發布流程，說明為什麼草稿網址會回 HTTP 404。
- 用兩位管理員同時編輯的例子，說明版本檢查、資料列鎖和操作紀錄的回滾測試。
- 說明相簿怎麼用一張表管理照片，再看排序和縮圖測試。這個公開版從空白資料庫建起，原站的私有資料搬移留在原專案處理。
