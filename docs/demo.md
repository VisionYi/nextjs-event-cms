# 展示與驗收

## 展示影片

[在 GitHub Release 下載示範影片](https://github.com/VisionYi/nextjs-event-cms/releases/tag/v0.1.0)。畫面使用隔離測試庫及合成身分。

| 展示段落 | 觀察重點 |
| --- | --- |
| 開場與會員資料 | 首頁讀出已發布活動。管理員初次登入先完成帳戶資料。 |
| 存草稿 | 後台儲存活動與文章。未登入的公開頁回 404。 |
| 發布與下架 | 發布後重新開啟公開網址可看到內容。下架後恢復 404。 |
| 角色拒絕 | 一般會員登入後仍無法建立活動。 |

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

資料庫測試使用 `event_cms_test`。Playwright 一次一個 worker，以 3210 開網站及隔離媒體目錄。Google OAuth callback 由測試模擬。要重新錄製同一支展示影片，可設定 `RECORD_PORTFOLIO=1` 後執行 `npm run test:e2e -- tests/e2e/cms.spec.ts`，展示畫面會擷取到測試輸出目錄的 `demo-frames/`，檔名附每個畫面的停留秒數。發布影片由這些實際驗證畫面剪接。

若本機已裝 Chrome，也可以將 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 設為 Chrome 執行檔的絕對路徑，再執行 `npm run test:e2e`。

## 兩個練習

- **PostgreSQL，5443**。在 [SQL lab](../labs/postgres/) 把 `.env.example` 複製成 `.env`，填本機 `DB_PASSWORD`。執行 `docker compose up -d --wait postgres`，再執行 `sh verify.sh`。SQL 包含建表、種子資料、CRUD／JOIN、約束、交易回滾及 `EXPLAIN`。
- **Next.js Route Handlers，3011／5445**。在 [API lab](../labs/route-handlers/) 執行 `make start`。開啟 [活動列表](http://localhost:3011/api/events) 或 [活動詳情](http://localhost:3011/api/events/forest)。`make test` 檢查已發布查詢、草稿過濾及資料庫帳號的唯讀權限。`make stop` 停止 lab。

## 面試文章素材

- 從草稿到公開頁。引用架構圖、HTTP 404 與錄影中的發布流程。
- 兩個管理員同時編輯。引用版本檢查、資料列鎖與稽核回滾測試。
- 把相簿收斂到單一資料表。引用 schema、照片順序及縮圖測試。這個公開版從乾淨資料庫建起，原站的私有資料搬移另屬原專案。
