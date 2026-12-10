# 資料庫關聯圖

作品版的 14 張網站資料表位於 `public`。箭頭表示 PostgreSQL 的 11 條外鍵關聯。

```mermaid
flowchart LR
  subgraph content["活動與相簿 · 5 張"]
    EC["event_categories<br/>活動分類"]
    E["events<br/>活動卡、發布與精選"]
    ED["event_details<br/>文章、影片與相簿設定"]
    PC["event_photo_categories<br/>單場活動的相簿分類"]
    EP["event_photos<br/>照片檔案與中繼資料"]
    EC -->|"1 對多"| E
    E -->|"1 對 0 或 1"| ED
    E -->|"1 對多"| PC
    PC -->|"1 對多 · event_id ＋ category_id"| EP
  end
  subgraph identity["登入與會員 · 5 張"]
    U["auth_users<br/>Better Auth 使用者"]
    A["auth_accounts<br/>Google 帳號綁定"]
    S["auth_sessions<br/>登入 session"]
    V["auth_verifications<br/>驗證記錄與期限"]
    M["members<br/>白名單、角色、啟用狀態"]
    U -->|"1 對多"| A
    U -->|"1 對多"| S
    U -->|"1 對 0 或 1"| M
  end
  subgraph engagement["互動 · 2 張"]
    C["comments<br/>活動留言"]
    L["comment_likes<br/>留言按讚"]
    C -->|"1 對多"| L
  end
  subgraph admin["後台 · 2 張"]
    AL["admin_audit_logs<br/>操作紀錄"]
    LK["admin_locks<br/>CMS 排他操作"]
  end
  E -->|"1 對多"| C
  M -->|"1 對多 · 作者"| C
  M -->|"1 對多 · 按讚者"| L
```

- `members.user_id` 可以留空，讓管理員先建白名單，會員之後再用 Google 綁定。
- `event_photos` 的分類外鍵同時比對活動與分類，避免把照片連到另一場活動的分類。
- `comment_likes` 每個會員對同一則留言最多一筆。
- `admin_audit_logs.actor_id` 和 `target_id` 保存操作當下的識別值，沒有資料庫外鍵。`auth_verifications` 和 `admin_locks` 也沒有外鍵。

[Prisma contract](../src/prisma/contract.prisma)
