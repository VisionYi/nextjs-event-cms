# 天堂體系活動回憶錄｜Next.js 活動 CMS

這是可在本機運行的 Next.js 全端原型。公開 repo 提供可重建的合成種子資料。訪客可以依關鍵字、分類與日期找活動，管理員可以整理相簿、以 TinyMCE 編輯文章、發布內容與檢查操作紀錄。

![公開版首頁](docs/homepage.png)

[架構與技術決策](docs/architecture.md) · [操作截圖、測試與練習](docs/demo.md)

## 我做了什麼

- 用 Next.js App Router 和 PostgreSQL 串起公開列表、內容詳情、會員與 CMS。公開查詢保留穩定的排序及分頁，瀏覽器透過 Server Actions 操作資料。
- 用 Better Auth、Google OAuth、白名單和角色保護管理操作。草稿及下架活動在公開網址回 HTTP 404。
- 讓編輯版本檢查、活動資料和稽核記錄在同一筆資料庫交易完成。相簿照片集中在單一資料表，留言先分頁再查當頁的作者和讚數。

## 本機啟動

1. **準備環境**

   啟動 Docker，確認 Node.js 24 以上及 npm 11 以上。接下來的指令都在 repo 根目錄執行。

2. **安裝套件並建立本機設定**

   ```sh
   npm ci
   make db-env
   ```

3. **設定 Google 登入（要使用會員或後台時）**

   - 在 `.env` 填入 `AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET`、`BETTER_AUTH_URL=http://localhost:3000` 和隨機產生的 `BETTER_AUTH_SECRET`。
   - 在 Google OAuth client 登記 `http://localhost:3000/api/auth/callback/google`。OAuth App 若處於 Testing，把登入帳號加入測試使用者。
   - 在 `.env` 用 `SEED_SUPER_ADMIN_EMAIL` 設定管理員，用 `SEED_MEMBER_EMAIL` 設定一般會員。首次登入後依畫面補填姓名與暱稱。

4. **初始化資料庫**

   ```sh
   make db-init
   ```

   - PostgreSQL 使用 `127.0.0.1:5444`。預設建立合成活動和照片，重跑會保留既有內容。
   - 若要匯入自己的活動，請在空白庫初始化前用 `SEED_BUNDLE` 指定匯入包目錄，並把對應的靜態圖檔放在 `public/images/`。初始化會驗證資料引用和媒體校驗值。

5. **啟動網站**

   ```sh
   npm run dev
   ```

   打開 [http://localhost:3000](http://localhost:3000)。若 3000 已被另一個網站使用，先停止該網站。

TinyMCE 8 自架使用 GPLv2+ 模式，編輯器資產由 npm 安裝後在本機產生。授權條款見 [TinyMCE 官方說明](https://www.tiny.cloud/docs/tinymce/latest/license-key/)。

[完整驗收指令](docs/demo.md)
