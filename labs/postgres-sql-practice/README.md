# P2 本機 PostgreSQL 練習

這是一套用假資料學 SQL 的練習：先建表、放入假資料，再練 CRUD、JOIN、資料限制、交易和查詢計畫。此練習使用自己的資料庫。作品集主站另有初始化流程。

```text
events（活動） ← registrations（報名） → members（會員）
                         ↓
              用活動 ID 與會員 ID 建立關聯
```

假資料包括三場活動、三名會員及三筆報名：Alice 和 Bob 報名森林活動，Carol 報名健走。活動內的文章標題、作者和 HTML 也都是假資料。

## 1. 啟動與完整驗證

先打開 Docker Desktop，在終端機進入本練習目錄：

```sh
cd labs/postgres-sql-practice
```

第一次在一台新電腦使用時，複製範本建立本機設定檔，填入自行設定的本機密碼：

```sh
cp .env.example .env
```

用文字編輯器開啟 `.env`，在 `DB_PASSWORD=` 後填入密碼並儲存。若 `.env` 已存在，就沿用原設定，不要重新複製覆蓋；密碼只留在本機，不寫進 Git 或聊天。Docker Compose 第一次建立資料卷時會使用這個密碼；之後只修改 `.env` 不會自動修改既有資料庫密碼。

啟動資料庫並跑完整驗證：

```sh
docker compose up -d --wait
./verify.sh
```

容器使用 PostgreSQL 17，只綁定本機 `127.0.0.1:5443`，不需要另外安裝 `psql`。驗證腳本會建立表、執行 seed 兩次、跑 CRUD／JOIN、測試限制與交易，再顯示 `EXPLAIN`。成功時會看到 `seed counts: 3,3,3`、`forest registrations: 2`、`commit verified` 和 `rollback verified`。

過程中看到重複報名與外鍵的 `ERROR` 是刻意製造的；腳本會核對錯誤屬於預期限制。若腳本提前結束或出現其他錯誤，不能當作驗證通過。

> `./verify.sh` 預期固定的三場活動、三名會員、三筆報名。seed 重跑會更新既有同 slug 假活動的標題、日期與文章欄位；如果你增加額外資料或改了這些活動，驗證前先留意，筆數也可能不再符合腳本預期。

## 用 DBCode 連線

先打開 Docker Desktop，並依上一節在本目錄執行 `docker compose up -d --wait`。DBCode 要與 Docker 在同一台電腦上執行，才能使用這組本機連線設定。

1. 在 Cursor 或 VS Code 開啟 DBCode；尚未安裝時，先從擴充功能搜尋並安裝 **DBCode**。
2. 在 DBCode 側邊欄點 **＋／Add Connection**，選擇 **PostgreSQL**。
3. 填入下列資料，按 **Test**；測試成功後按 **Save connection**。

| 欄位 | 設定 |
| --- | --- |
| Connection name | `天堂回憶錄 - P2 練習`，名稱可自行修改 |
| Host | `127.0.0.1` |
| Port | `5443` |
| Authentication | Username / Password |
| Username | `memoir_p2` |
| Password | 本機 `.env` 中 `DB_PASSWORD=` 等號後面的值 |
| Database | `memoir_p2` |
| SSL / TLS | 關閉；這個僅限本機的 P2 容器沒有啟用 SSL |

在編輯器開啟本目錄的 `.env`，將 `DB_PASSWORD` 的值複製到 Password 欄位；不要把密碼貼到聊天或提交到 Git。DBCode 可選擇將密碼存入編輯器的 Secret Storage，也可選擇每次連線時輸入。`.env` 若在資料庫第一次建立後被更改，裡面的新值不會自動更新資料庫原密碼。

連線成功後，在連線樹狀清單展開 `public` → `Tables`，應可看到 `events`、`members`、`registrations`。如果尚未執行過 `./verify.sh`，先依上一節建立資料表及假資料。

可在 DBCode 的 SQL 查詢視窗先執行 `SELECT * FROM events;`，應看到三筆假活動。若連線失敗，先確認 Docker Desktop 與 P2 容器已啟動，再檢查 `127.0.0.1`、`5443`、帳號、密碼和本機 SSL 設定。完整介面說明見 [DBCode 官方連線文件](https://dbcode.io/docs/connections/create)。

## 2. 六個 SQL 檔案

SQL 檔位於 [sql](sql/)；建議依編號閱讀。檔案可放進文字編輯器看，也可依下一節的指令實際執行。

| 檔案 | 做什麼 | 練習重點 |
| --- | --- | --- |
| [01_schema.sql](sql/01_schema.sql) | 建立三張表與會員報名索引 | 主鍵、外鍵、唯一限制、欄位型別與索引。`IF NOT EXISTS` 不會修改已存在的表結構。 |
| [02_seed.sql](sql/02_seed.sql) | 放入三場假活動、三名假會員、三筆假報名 | `INSERT`、JOIN 與 `ON CONFLICT`；重跑不新增相同會員與報名，活動欄位則會更新。 |
| [03_crud_join.sql](sql/03_crud_join.sql) | 對暫時會員新增、查詢、修改、刪除，再查活動與會員的關聯 | CRUD 分別是 Create、Read、Update、Delete；JOIN 用外鍵串起三張表。整份練習最後 `ROLLBACK`，不保留暫時修改。 |
| [04_constraints.sql](sql/04_constraints.sql) | 故意重複報名，及報名不存在的活動 | 分別觀察唯一限制與外鍵拒絕。兩個失敗語句要分開執行；錯誤是預期結果。 |
| [05_transaction.sql](sql/05_transaction.sql) | 先新增 craft 報名，再故意重複報名 forest | 在同一交易中任一步失敗，未提交的變更不會保留；驗證腳本會實際檢查 craft 報名仍為 0。 |
| [06_explain.sql](sql/06_explain.sql) | 列出 JOIN 查詢的執行計畫 | 觀察資料庫選擇如何查表、使用哪些索引。小資料量採循序掃描也可能合理。 |

`events.slug` 是活動代碼；`members.email` 是會員識別資料；`registrations.event_id` 與 `member_id` 分別指向活動及會員的 ID。報名表的 `(event_id, member_id)` 唯一限制防止同一人重複報名同一場活動。

## 3. 一次執行一份檔案

以下指令都先在本目錄執行，並確認資料庫已啟動。第一次練習先跑上面的 `./verify.sh`，確保表格與假資料已建立。

例如，執行 CRUD 和 JOIN：

```sh
docker compose exec -T postgres \
  psql -X -U memoir_p2 -d memoir_p2 -v ON_ERROR_STOP=1 \
  < sql/03_crud_join.sql
```

預期看到暫時會員的新增、查詢、修改、刪除結果，JOIN 列出 `forest / alice@example.test`、`forest / bob@example.test`、`hiking / carol@example.test`，最後是 `ROLLBACK`。

看查詢計畫時，把最後一行的檔名改成 `sql/06_explain.sql`。執行 01 或 02 也可用相同方式替換檔名；注意 02 會更新既有 seed 活動欄位。

`04_constraints.sql` 含兩個刻意失敗的語句，搭配 `ON_ERROR_STOP=1` 整檔執行時，第一個錯誤就會停止，第二個不會執行。建議用 `./verify.sh` 分別驗證兩種錯誤，或在下一節的互動介面中逐句執行。執行 `05_transaction.sql` 時同樣會在預期的重複報名錯誤處停止；連線關閉後，未提交的交易會回滾。

## 4. 進入 psql 自己查

```sh
docker compose exec postgres psql -U memoir_p2 -d memoir_p2
```

進入後，可先列出資料表，再逐句查詢：

```sql
\dt
SELECT * FROM events;
SELECT * FROM members;
SELECT * FROM registrations;
```

SQL 語句以分號結束。輸入 `\q` 離開 `psql`。例如想看森林活動有哪些會員：

```sql
SELECT e.slug, m.email
FROM registrations r
JOIN events e ON e.id = r.event_id
JOIN members m ON m.id = r.member_id
WHERE e.slug = 'forest'
ORDER BY m.email;
```

預期結果是 Alice 與 Bob 兩列。`e`、`r`、`m` 是資料表的簡稱；`ON` 指定表格之間用哪個 ID 對應。

## 5. 交易與索引怎麼看

`BEGIN` 開始一組交易；成功後 `COMMIT` 才保存，`ROLLBACK` 則取消尚未提交的整組變更。`05_transaction.sql` 的第二筆報名違反唯一限制，因此第一筆也不保留。`./verify.sh` 另外測試成功的 `COMMIT`，確認假會員在另一次查詢仍存在後再刪除。

`EXPLAIN` 顯示 PostgreSQL 預計怎麼查。實測曾使用會員 email、報名會員 ID 與活動主鍵索引；資料筆數和統計改變時，查詢計畫也可能不同。可用驗證腳本重現查詢計畫。

## 6. 停止與清除練習環境

```sh
docker compose stop
```

停止服務並保留練習資料；下次可再執行 `docker compose up -d --wait`。

若你確定要刪除**此 P2 專用容器與全部練習資料**，在本目錄執行：

```sh
docker compose down -v
```

下次啟動並執行 `./verify.sh` 時會重新建立空白資料庫與假資料。不要在其他 Compose 專案目錄執行這個清除指令。
