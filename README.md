# 天堂體系活動回憶錄｜Next.js 活動 CMS

這是可在本機運行的 Next.js 全端原型。公開 repo 提供可重建的合成種子資料。訪客可以依關鍵字、分類與日期找活動，管理員可以整理相簿、以 TinyMCE 編輯文章、發布內容與檢查操作紀錄。

![公開版首頁](docs/homepage.png)

[架構與技術決策](docs/architecture.md) · [操作截圖、測試與練習](docs/demo.md)

## 我做了什麼

- 用 Next.js App Router 和 PostgreSQL 串起公開列表、內容詳情、會員與 CMS。公開查詢保留穩定的排序及分頁，瀏覽器透過 Server Actions 操作資料。
- 用 Better Auth、Google OAuth、白名單和角色保護管理操作。草稿及下架活動在公開網址回 HTTP 404。
- 讓編輯版本檢查、活動資料和稽核記錄在同一筆資料庫交易完成。相簿照片集中在單一資料表，留言先分頁再查當頁的作者和讚數。

## 本機啟動

準備 Docker、Node.js 24 以上和 npm 11 以上，在 repo 根目錄執行：

```sh
npm ci
make db-init
npm run dev
```

前台在 [http://localhost:3000](http://localhost:3000)，PostgreSQL 在 `127.0.0.1:5444`。初始化會建立本機 `.env`，加入合成活動與照片。重跑保留已編輯資料。兩個網站若都用 3000，先停止正在使用該埠的網站。

要操作真實登入，在 `.env` 填入自己的 `AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET`、`BETTER_AUTH_URL` 與隨機產生的 `BETTER_AUTH_SECRET`。在 Google OAuth client 登記 `http://localhost:3000/api/auth/callback/google`。若 OAuth App 在 Testing，把登入帳號加到測試使用者。管理員和一般會員的本機白名單可分別透過 `SEED_SUPER_ADMIN_EMAIL`、`SEED_MEMBER_EMAIL` 設定，再執行 `make db-init`。首次登入會要求補填姓名與暱稱。

本機若已有活動匯入包，可在空白開發庫初始化前，把 `SEED_BUNDLE` 設為匯入包目錄。匯入會檢查媒體校驗值及資料引用。靜態圖檔須放在對應的 `public/images/` 位置。

TinyMCE 8 自架使用 GPLv2+ 模式，編輯器資產由 npm 安裝後在本機產生。授權條款見 [TinyMCE 官方說明](https://www.tiny.cloud/docs/tinymce/latest/license-key/)。

[完整驗收指令](docs/demo.md)
