# Next.js 活動 REST API 練習

這是獨立的本機練習：Next.js Route Handler → Zod 驗證 → 活動資料層 → pg Pool／交易 → PostgreSQL。資料為三場合成活動（兩場已發布），沒有活動網站前端，API 回傳 JSON，並提供一張合成素材的範例圖。寫入 token 僅是本機練習保護，並非正式會員授權。

## 啟動

只需 Docker Desktop 與 Docker Compose，在本目錄執行：

```sh
docker compose --profile setup run --rm setup
docker compose up -d --build api
```

首次 setup 建立未追蹤 `.env` 與獨立密碼、token；再次執行不覆寫。PostgreSQL 綁定 127.0.0.1:5445，API 使用 http://localhost:3011。帳號 `event_api_app`，資料庫 `event_api`；DBCode 密碼取自 `.env` 的 `DB_APP_PASSWORD`，本機 SSL 關閉。資料保存在獨立 Docker 資料卷，正常停止不會清除：

```sh
docker compose logs -f api
docker compose stop
docker compose --profile test run --rm --build tests
```

測試只允許 `event_api_test`。若明確決定刪除本專案容器及全部練習資料卷，可在此目錄執行 `docker compose down -v`；不要在其他目錄使用。初始化會補缺少的示範列，不覆寫既有列。

## Apidog 練習

可在 [Apidog 公開 API 規範](https://y4io27lq0v.apidog.io/) 查閱五個端點、請求欄位和回應範例。要送出請求，先依上方步驟啟動 API，再將 Apidog 本機環境的 Base URL 設為 `http://localhost:3011`。

GET `/api/events` 查清單，GET `/api/events/forest` 查詳情。建立、修改、刪除依序使用 POST `/api/events`、PATCH 和 DELETE `/api/events/{slug}`。

寫入預設關閉，手動開啟後使用 `.env` 中 `LOCAL_API_TOKEN` 設為個人本機 Bearer Token，勿存到共享文件：

```sh
ENABLE_LOCAL_API_WRITES=true docker compose up -d api
ENABLE_LOCAL_API_WRITES=false docker compose up -d api
```

未啟用回 403；啟用但未帶 token 回 401。POST 使用 Content-Type `application/json`，完整欄位與範例見下方 POST 完整 JSON 範例。成功回 201，修改回 200，刪除回 204；重複 slug 回 409。練習會修改此專案自己的開發庫。

來源閱讀建議：從 `src/app/api/events` 開始，再看 `src/contracts/events.ts`、`src/server/events` 和 `src/server/db/pool.ts`。實際資料格式、驗證與資料庫限制以程式為準。

POST 完整 JSON 範例（`published: false` 是草稿，公開 GET 不會列出）：

```json
{
  "slug": "forest-practice", "code": "PRACTICE", "title": "森林練習活動",
  "date": "2026-12-01", "category": "戶外", "location": "桃園", "excerpt": "練習活動",
  "cover": {"src":"/images/demo-landscape-1.jpg","alt":"森林","width":512,"height":286},
  "startTime":"09:00", "endTime":"12:00", "participantCount":10, "story":"示範資料", "photos":[],
  "content": {
    "article":{"title":"活動紀錄","author":"示範作者","bodyHtml":"<p>一起走進森林。</p>"},
    "timeline":[], "location":{"title":"森林步道","address":"桃園","reminder":"攜帶水壺"},
    "video":{"image":{"src":"/images/demo-landscape-1.jpg","alt":"森林","width":512,"height":286},"description":"示範影片"}
  },
  "published":false
}
```

以 token 建立後，可 PATCH `/api/events/forest-practice`，本文用 `{"published":true}`，再以 GET 讀取，最後 DELETE 刪除該筆。不要刪除原有示範活動。

## 從架構開始學：一個請求怎麼走

```text
Apidog 發出 HTTP 請求
        ↓
src/app/api/events/.../route.ts   判斷方法、回應狀態碼
        ↓
src/contracts/events.ts           Zod 驗證輸入格式
        ↓
src/server/events/                查詢或處理新增、修改、刪除
        ↓
src/server/db/pool.ts             取得 pg 連線；必要時使用交易
        ↓
PostgreSQL                        查詢、儲存資料與執行約束
```

以 `POST /api/events` 為例：Route Handler 先呼叫本機寫入保護，確認允許寫入且 Bearer token 正確；接著讀取 JSON，使用 Zod 檢查欄位；資料有效才呼叫寫入函式。寫入函式會清理文章 HTML，並在同一個交易裡寫入活動主表與詳情表。兩個步驟成功後才提交，任一個失敗則回滾。最後，路由回傳 HTTP 201 和 JSON。

以 `GET /api/events/forest` 為例：路由取得網址中的 slug、檢查格式，查詢層用參數化 SQL 查出已發布活動，整理成公開資料後回傳 JSON。不存在或未發布則回 404。讀取不需要 Bearer token。

### 每個資料夾為什麼存在？

| 檔案／位置 | 負責什麼 | 可以先看哪裡 |
| --- | --- | --- |
| [集合路由](src/app/api/events/route.ts) | `GET /api/events` 與 `POST /api/events` 的 HTTP 入口。 | `GET`、`POST` 函式；`Response.json` 產生回應。 |
| [單筆路由](src/app/api/events/%5Bslug%5D/route.ts) | 依網址 slug 讀取、修改或刪除一場活動。 | `[slug]` 是動態網址區段；`params` 取得實際值。 |
| [資料契約](src/contracts/events.ts) | 定義 Zod 驗證規則與推導出的 TypeScript 型別。 | `createEventSchema` 和 `patchEventSchema`；型別檢查無法取代外部輸入的執行時驗證。 |
| [查詢](src/server/events/repository.ts) | 查已發布活動，整理成公開資料。 | `getEvents`、`getEvent`；SQL 的 `$1` 對應參數陣列。 |
| [寫入](src/server/events/mutations.ts) | 新增、修改和刪除活動；安排兩表交易。 | `createEvent`、`patchEvent`、`deleteEvent`。 |
| [連線池與交易](src/server/db/pool.ts) | 重用資料庫連線；交易使用同一條連線並負責提交、回滾與歸還。 | `getPool`、`withTransaction`。 |
| [初始化](src/server/db/init.ts) | 本機建立帳號、資料表、權限及示範資料。 | 兩張 `CREATE TABLE` 和 seed；這不是正式 migration。 |
| [本機寫入保護](src/server/local-write-guard.ts) | 檢查明確開關、資料庫位置和 token。 | `guardDevWrite`；此機制不是會員身分驗證。 |
| [錯誤回應](src/server/api-response.ts) | 將驗證及資料庫錯誤轉成一致的 HTTP 回應，並限制請求本文大小。 | `errorResponse`、`readJson`。 |
| [測試](src/server/tests/) | 使用獨立測試庫驗證資料層、權限和 HTTP 行為。 | 三份 `*.integration.ts`。 |

`events` 保存活動摘要；`event_details` 透過 `event_id` 對應同一活動的時間、文章、照片等詳情。`slug` 是網址識別字，例如 `forest`；資料庫 `id` 則由伺服器用來識別資料列。新增時兩表資料要一起成功，因此需要交易。SQL 的 `$1`、`$2` 與參數陣列把資料值交給 `pg` 處理，避免把使用者輸入當成 SQL 語法。

### Docker 中有哪些角色？

- **setup**：首次產生自己的 `.env`；已存在就保留。
- **postgres**：保存活動資料。開發庫為 `event_api`，整合測試使用 `event_api_test`。
- **init**：等待資料庫可用後，建立必要帳號、表格與示範資料。重跑使用 `ON CONFLICT DO NOTHING`，不覆寫既有 seed 資料列。
- **api**：提供 HTTP 端點，使用受限的 `event_api_app` 帳號。
- **tests**：執行型別、lint、單元及隔離資料庫整合測試。

## 怎麼讀 API 回應？

一個 HTTP 請求包含「方法、網址、標頭」，寫入時通常再加 JSON 本文。回應包含「狀態碼、標頭與本文」。本範例成功資料放在 `data` 裡；錯誤則放在 `error` 裡，例如：

```json
{
  "error": { "code": "NOT_FOUND", "message": "找不到活動。" }
}
```

| 狀態碼 | 代表什麼 | 何時可觀察 |
| --- | --- | --- |
| 200 | 查詢或修改成功 | GET 或 PATCH 成功 |
| 201 | 建立成功 | POST 建立一場活動 |
| 204 | 刪除成功，沒有回應本文 | DELETE 成功；不要預期 JSON |
| 400 | 輸入不符合規則或 JSON 格式錯誤 | slug 不符規則、必填欄位不足等 |
| 401 | token 缺少或不正確 | 已啟用寫入但 Bearer token 無效 |
| 403 | 本機寫入未開啟或設定不符合限制 | 預設呼叫 POST／PATCH／DELETE |
| 404 | 找不到資料 | 查詢不存在或未發布活動 |
| 409 | 資料與唯一限制衝突 | 重複建立相同 slug |
| 413／415 | 本文過大／格式不支援 | 超過 1 MiB，或沒有使用 JSON 類型 |
| 503 | 資料服務暫時不可用 | 資料庫連線或逾時等錯誤 |

## Apidog 跟著做：查詢到刪除

1. 依「啟動」章節啟動容器。在自己的 Apidog 專案建立或選用**本機環境**，將 Base URL 設為 `http://localhost:3011`，確認目前選中的是該環境。原主網站是 3000；不要混用。
2. 開啟 **Get events**，確認方法是 GET、路徑是 `/api/events`，按 Send。預期 200，`data` 為陣列；初始有兩場已發布的合成活動。展開其中一筆的 `slug`、`title` 與 `cover` 看欄位。
3. 開啟 **Get event detail**，將路徑參數 `slug` 設為 `forest` 後送出。預期 200，`data.content.article.bodyHtml` 是文章內容。換成不存在的 slug，預期 404。
4. 在終端機於本專案目錄執行 `ENABLE_LOCAL_API_WRITES=true docker compose up -d api`。到本機 `.env` 找到 `LOCAL_API_TOKEN` 的值，在 Apidog 的 Authorization 選 **Bearer Token** 並填入；只存個人本機，不貼到聊天或共享文件。
5. 開啟 **Post event**：方法 POST、路徑 `/api/events`，在 Body 選 JSON，貼上前面「POST 完整 JSON 範例」。確認 `Content-Type: application/json`。送出後預期 201；記下範例 slug `forest-practice`。如果該 slug 已存在會回 409，改一個尚未使用的 slug 並在後續步驟使用相同值。
6. 範例一開始 `published` 為 `false`，用公開 GET 查這筆會回 404。開啟 **Patch event detail**，slug 設為剛才建立的值，使用 JSON 本文 `{"published":true}`，送出後預期 200。再用 GET 查該 slug，預期 200。PATCH 的頂層欄位未提供時保留；`content` 等巢狀群組一旦提供會整組替換，並非深層合併。
7. 開啟 **Delete event**，slug 設為剛才建立的練習值，送出後預期 204、沒有本文。再次 GET 預期 404。請只刪除自己建立的練習資料。
8. 練習完在終端機執行 `ENABLE_LOCAL_API_WRITES=false docker compose up -d api` 關閉寫入。若看到 403，先確認寫入開關和容器；看到 401，檢查 Bearer token 是否來自**這個範例專案**的 `.env`。

### 自動測試怎麼看？

在本目錄執行 `docker compose --profile test run --rm --build tests`。它會執行型別檢查、lint、文章清理測試、資料層與 HTTP 整合測試。整合測試只允許 `event_api_test`，會檢查權限、交易回滾、查詢逾時與 API 讀寫；這跟你手動操作 Apidog 的 `event_api` 開發庫不同。測試指令失敗或中斷時，依終端機錯誤訊息檢查，不要把先前的歷史紀錄當成這次通過。

舊的唯讀 lab 若已建立 `.env`，沿用原資料庫密碼，另外補一個本機隨機 `LOCAL_API_TOKEN` 才能啟用寫入。可在終端機用 `openssl rand -hex 32` 產生。
