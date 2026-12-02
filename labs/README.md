# 後端練習

兩個練習各自用 Docker Compose 和合成資料，可以獨立跑。

| 練習 | 可以做什麼 | 本機連線 |
| --- | --- | --- |
| [postgres-sql-practice](postgres-sql-practice/README.md) | 用 SQL 建表、查 JOIN、測唯一與外鍵限制、提交和回滾，讀 `EXPLAIN`。 | PostgreSQL `5443` |
| [nextjs-event-api](nextjs-event-api/README.md) | 用 Next.js Route Handlers 提供活動 JSON，練 GET、Zod 驗證、PostgreSQL 交易及 Apidog CRUD。 | API `3011`、PostgreSQL `5445` |

Route Handlers 是 App Router 用來處理 HTTP 請求的 `route.ts` 檔案。這裡用它把活動資料做成 API。API 預設只開放 GET，寫入要在本機明確啟用並帶私人練習 token。
