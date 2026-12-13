# 天堂體系活動回憶錄｜Next.js 活動 CMS

這是一個用 Next.js 做的社群活動回憶錄，讓訪客重看活動紀實、照片和影片，也讓主辦方能在 CMS 後台整理內容、儲存草稿、發布和下架。此專案附了初始化資料，照下面的步驟就能在本機跑起來。

![公開版首頁](docs/Screenshot/homepage.png)

[網站功能](#網站功能) · [本機啟動](#本機啟動) · [Docker Compose 本機部署](#docker-compose-本機部署) · [會員導入與角色](#會員導入與角色) · [操作截圖與測試](docs/demo.md) · [架構與技術決策](docs/architecture.md) · [資料庫關聯圖](docs/database-map.md) · [前端 Design Tokens](docs/design-tokens.md) · [Labs 後端練習](#labs-後端練習)

## 網站功能

| 誰會用 | 哪些頁面 | 可以做什麼 |
| --- | --- | --- |
| 訪客 | 首頁 `/`、活動詳情 `/events/[slug]` | 依關鍵字、分類和日期找活動，瀏覽首頁精選、活動文章、時間軸、相簿、影片及公開留言。 |
| 會員 | 登入 `/login`、帳戶資料 `/member/profile` | 白名單會員以 Google 登入，填寫姓名與暱稱。完成設定後可在活動詳情留言、按讚或取消讚。 |
| 管理員 | 活動管理 `/admin/events`、新增與編輯活動 | 用 TinyMCE 編輯文章，整理封面和相簿照片，儲存草稿、發布或下架。 |
| 超級管理員 | 會員管理 `/admin/members`、操作紀錄 `/admin/audit` | 管理登入白名單、會員角色與啟用狀態，查閱後台操作紀錄。 |

### CMS 後台活動編輯

管理員可以調整活動基本資料、預覽 16:9 封面，並用 TinyMCE 編輯內文與維護活動時間軸。截圖中的活動已發布，儲存後會立即更新公開內容。

![CMS 後台活動編輯畫面](docs/Screenshot/admin-event-edit.png)

[一分鐘看活動怎麼發布](docs/demo.md#一分鐘看活動怎麼發布)

## 我做了什麼

- 活動列表、詳情、會員頁和 CMS 都用 Next.js App Router，資料存在 PostgreSQL。公開列表有固定的排序規則，也支援分頁。表單送出後，由 Server Actions 處理。
- 登入用 Better Auth 和 Google OAuth。網站再依白名單和會員角色決定誰能進後台、能做哪些操作。直接開草稿或下架活動的網址會收到 HTTP 404。
- 存活動時，會在同一筆資料庫交易裡檢查編輯版本、更新活動和寫下操作紀錄。相簿照片集中在一張表。留言先分頁，再查當頁的作者和讚數。

## Labs 後端練習

兩個練習都用 Docker Compose 和合成資料，各自有獨立的資料庫，可以單獨啟動。共用導覽見 [Labs README](labs/README.md)。

- [postgres-sql-practice](labs/postgres-sql-practice/README.md) 練 PostgreSQL 的 JOIN、約束、交易回滾和 `EXPLAIN`。照 README 啟動資料庫後，用 `sh verify.sh` 跑一遍。
- [nextjs-event-api](labs/nextjs-event-api/README.md) 練用 Next.js Route Handlers 做活動 API，包含 Zod 驗證與 PostgreSQL 交易。從 GET 查詢開始，再依 README 用 Apidog 練習本機新增、修改和刪除。

## 本機啟動

1. **準備環境**

啟動 Docker，確認 Node.js 使用 24.11 以上的 24.x 或 26 以上，並使用 npm 11 以上。接下來的指令都在 repo 根目錄執行。

2. **安裝套件並建立本機設定**

   ```sh
   npm ci
   make db-env
   ```

   `make db-env` 會依 [設定範本](.env.example) 建立 `.env.local`。

3. **設定 Google 登入（要使用會員或後台時）**

   - 在 `.env.local` 填入 `AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET`、`BETTER_AUTH_URL=http://localhost:3000` 和至少 32 個字元的隨機 `BETTER_AUTH_SECRET`。
   - 在 Google OAuth client 登記 `http://localhost:3000/api/auth/callback/google`。OAuth App 若處於 Testing，把登入帳號加入測試使用者。
   - 會員白名單在資料庫初始化後，以 `npm run members:add` 新增；詳見下方「會員導入與角色」。

4. **初始化資料庫**

   ```sh
   make db-init
   ```

   - PostgreSQL 使用 `127.0.0.1:5444`。資料保存在 `event-cms-original_prisma8_pgdata` volume。空白庫會建立合成活動和照片，重跑會保留既有內容。
   - `SEED_BUNDLE` 有指定時，`make db-init` 會優先將活動包匯入空白庫，填入活動、相簿和影片設定。對應的靜態圖檔需放在 `public/images/`。重跑會核對活動內容與媒體校驗值，發現不同資料時會停止。

5. **啟動網站**

   ```sh
   npm run dev
   ```

   同機打開 [http://localhost:3000](http://localhost:3000)；同一 Wi‑Fi 的裝置可使用這台電腦目前的 IPv4 位址。若 3000 已被另一個網站使用，先停止該網站。

## Docker Compose 本機部署

這個流程把網站與 PostgreSQL 都放進 Docker，適合在單台電腦驗收容器版。它不是已設定好網域、HTTPS 或雲端主機的公開部署方案。網站映像使用 Next.js standalone build；資料庫使用 Compose volume，封面與相簿使用主機上的 `.local-media/` 目錄。

在 repo 根目錄執行：

```sh
npm ci
make db-env
# 需要 Google 登入時，依上方步驟填好 .env.local
make build
make start
make status
```

`make db-env` 只會建立缺少的 `.env.local`，不會覆蓋既有檔案。`make build` 建立網站映像；`make start` 會啟動 PostgreSQL、初始化資料表與合成活動，建立媒體資料夾並啟動網站容器。完成後開啟 [http://localhost:3000](http://localhost:3000)，再從主機執行 `npm run members:add` 新增第一位超級管理員和其他會員。`make start` 會在主機端執行初始化程式，因此第一次使用前要先跑 `npm ci`。

常用指令：

| 指令 | 用途 |
| --- | --- |
| `make logs` | 持續查看網站容器日誌。 |
| `make stop` | 停止網站容器；不刪除資料庫或上傳檔案。 |
| `make db-stop` | 停止 PostgreSQL 容器；資料仍保留在 Docker volume。 |
| `make status` | 查看網站容器和主機埠號狀態。 |

PostgreSQL 預設只映射到主機的 `127.0.0.1:5444`；網站埠號預設為 `3000`。可用 `PORT=3001 make start` 改網站主機埠號；若使用 Google 登入，也要同步更新 `.env.local` 的 `BETTER_AUTH_URL` 和 Google OAuth callback。`make stop`、`make db-stop` 都會保留資料；活動照片與封面位於 `.local-media/covers/`、`.local-media/event-photos/`，資料庫則保存在 `prisma8_pgdata` volume。

同一 Wi‑Fi 的裝置可用這台電腦目前的 IPv4 瀏覽公開頁面。會員登入使用 Google OAuth；開發設定以 `localhost` 為登入網址。程式會拒絕未使用 HTTPS 的一般 IP 網址，因此透過 Wi‑Fi IP 登入會員需要另外設定 HTTPS 網域、`BETTER_AUTH_URL` 與 Google callback。

## 會員導入與角色

網站不開放任意 Google 帳號直接註冊；登入前必須先把已驗證的 Google email 加入啟用中的會員白名單。角色由高至低如下：

| 角色 | 權限 |
| --- | --- |
| `SUPER_ADMIN` 超級管理員 | 管理活動、會員角色與啟用狀態，查看操作紀錄。 |
| `ADMIN` 日常管理員 | 建立、編輯、發布與下架活動，整理封面和相簿。 |
| `MEMBER` 一般會員 | 完成個人資料後，在活動頁留言、按讚或取消讚。 |

### 新增會員

資料庫初始化完成後（本機開發執行 `make db-init`；Docker Compose 執行 `make start`），在主機的 repo 根目錄執行：

```sh
npm run members:add
```

依提示輸入 email，再選擇角色。第一次操作請先新增一位 `SUPER_ADMIN`；完成後以該 Google 帳號登入 `/login`，再到 `/member/profile` 設定姓名與暱稱。要新增其他會員時重跑同一指令。此指令只允許寫入 `.env.local` 指定的本機開發庫；已存在的 email 會保留原設定。

第一位超級管理員登入後，也可以到 `/admin/members` 新增會員、調整角色或停用／重新啟用帳號。這個頁面只允許超級管理員使用。會員管理變更會寫入操作紀錄；停用帳號後，該帳號無法繼續登入。

TinyMCE 8 自架使用 GPLv2+ 模式，編輯器資產由 npm 安裝後在本機產生。授權條款見 [TinyMCE 官方說明](https://www.tiny.cloud/docs/tinymce/latest/license-key/)。

[完整成果和指令](docs/demo.md)
