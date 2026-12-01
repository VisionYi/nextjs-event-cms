# 架構與技術決策

```mermaid
flowchart LR
  Browser["瀏覽器"] --> Page["Server Components"]
  Browser --> Action["Server Actions"]
  Browser --> Route["Route Handlers"]
  Page --> Service["業務服務"]
  Action --> Service
  Route --> Auth["Better Auth"]
  Route --> Service
  Service --> PG[("PostgreSQL")]
  Auth --> PG
  Service --> Media[("本機媒體")]
```

## 目錄

| 位置 | 負責範圍 |
| --- | --- |
| `src/app/`、`src/proxy.ts` | 路由、版型及頁面讀取。公開活動網址在頁面串流前檢查發布狀態。 |
| `src/components/`、`src/hooks/` | 介面、表單、篩選與互動狀態。 |
| `src/actions/`、`src/contracts/` | 伺服器操作入口及 Zod 資料驗證。 |
| `src/services/` | 角色、活動、發布、相簿、留言及資料庫交易。 |
| `src/prisma/` | Prisma contract、產生檔、共用 PostgreSQL 連線池。 |
| `scripts/`、`tests/` | 本機初始化及合成資料，隔離的資料庫整合測試和 Playwright。 |
| `labs/` | 可獨立執行的 PostgreSQL 與 Next.js Route Handler 練習。 |

## 怎麼確保資料一致

- **草稿與下架**。資料庫的發布旗標控制前台可見性，Proxy 在公開活動頁開始回應前檢查狀態。媒體路由另查圖檔所屬活動與角色。
- **角色與會員資料**。Google 登入綁定啟用中的白名單。補填姓名及暱稱後才能使用管理或會員互動功能。Server Actions 再核對角色，交易內重新查關鍵權限。
- **並行編輯**。`events.updated_at` 是表單版本。儲存前鎖定活動並比較版本，寫入和稽核放在同一個交易。整合測試會觸發稽核寫入失敗，確認活動修改一併回滾。
- **相簿與留言**。照片 metadata 在 `event_photos`，大圖和縮圖放本機媒體目錄。留言先選定當頁 20 筆，再計算該頁的作者與讚數，使用同一個 SQL snapshot。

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
