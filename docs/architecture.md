# 架構與技術決策

[資料庫關聯圖](database-map.md)

```mermaid
flowchart LR
  Browser["瀏覽器"] --> Page["Server Components"]
  Browser --> Action["Server Actions"]
  Browser --> Route["Route Handlers"]
  Page --> Service["業務服務"]
  Action --> Service
  Route --> Auth["Better Auth"]
  Route --> Service
  Service --> Prisma["Prisma 8 client"]
  Auth -->|Prisma adapter| Prisma
  Prisma --> Pool["共用 pg.Pool"]
  Pool --> PG[("PostgreSQL")]
  Service --> Media[("本機媒體")]
```

## 目錄

| 位置 | 負責範圍 |
| --- | --- |
| `src/app/`、`src/proxy.ts` | `src/app/` 放頁面和版型。有人打開公開活動網址時，`src/proxy.ts` 會在頁面開始串流前確認活動是否已發布。 |
| `src/components/`、`src/hooks/` | 介面、表單、篩選與互動狀態。 |
| `src/actions/`、`src/contracts/` | 伺服器操作入口及 Zod 資料驗證。 |
| `src/services/` | 角色、活動、發布、相簿、留言及資料庫交易。 |
| `src/prisma/` | Prisma contract、產生檔、共用 PostgreSQL 連線池。 |
| `scripts/`、`tests/` | 本機初始化及合成資料，隔離的資料庫整合測試和 Playwright。 |
| `labs/` | 可獨立執行的 PostgreSQL 與 Next.js Route Handler 練習。 |

## 資料庫查詢與初始化

- 單表寫入和模型關聯查詢用 `db.orm`。首頁影片和公開照片用 `db.sql` 組跨表查詢。列表、批次彙總和留言 CTE 用參數化的 `db.raw.sql`。同日活動以 PostgreSQL 的 `COLLATE "C"` 依 ID 排序，讓分頁游標可接續。
- PostgreSQL runtime 和 Better Auth adapter 使用 Prisma 8 RC.28，CLI 使用 RC.41，Better Auth 使用 1.7.30。服務與登入共用一個 Prisma client 及連線池。
- `make db-init` 依本專案的 contract 預覽並建立 PostgreSQL 17 結構。Auth 四表的日期欄位使用毫秒精度，執行角色可讀取 `prisma.signatures`。本機以全新 `prisma8_pgdata` volume 開始，舊 volume 可搭配舊版程式回查。

## 怎麼確保資料一致

- **草稿與下架**。前台只顯示資料庫裡標成已發布的活動。Proxy 會在頁面開始回應前檢查發布狀態。直接請求圖檔時，媒體路由會另外檢查圖檔所屬的活動和請求者的角色。
- **角色與會員資料**。Google 帳號須在啟用中的白名單內。登入後補齊姓名和暱稱，才能使用管理或會員互動功能。Server Actions 會核對角色，涉及關鍵操作的權限也會在交易內再確認一次。
- **並行編輯**。兩個人同時編輯時，用 `events.updated_at` 判斷表單是不是舊版。存檔前先鎖住該筆活動並核對版本，再把活動更新和操作紀錄寫進同一筆交易。整合測試會刻意讓操作紀錄寫入失敗，確認活動更新也會回滾。
- **相簿與留言**。照片資訊存在 `event_photos`，大圖和縮圖留在本機媒體目錄。留言每頁 20 筆，選出當頁留言後，再用同一個 SQL 快照取作者資料和計算讚數。

```mermaid
erDiagram
  EVENT_CATEGORIES ||--o{ EVENTS : contains
  EVENTS ||--o| EVENT_DETAILS : describes
  EVENTS ||--o{ EVENT_PHOTO_CATEGORIES : groups
  EVENT_PHOTO_CATEGORIES ||--o{ EVENT_PHOTOS : contains
  EVENTS ||--o{ COMMENTS : has
  MEMBERS ||--o{ COMMENTS : writes
  MEMBERS ||--o{ COMMENT_LIKES : gives
  COMMENTS ||--o{ COMMENT_LIKES : receives
  AUTH_USERS o|--o| MEMBERS : binds
  AUTH_USERS ||--o{ AUTH_SESSIONS : opens
  AUTH_USERS ||--o{ AUTH_ACCOUNTS : links
```

[資料庫 contract](../src/prisma/contract.prisma) · [活動交易](../src/services/event-writes.ts) · [CMS 與稽核](../src/services/cms.ts) · [留言查詢](../src/services/comments.ts)
