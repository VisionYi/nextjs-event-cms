.DEFAULT_GOAL := help
.PHONY: help build start stop status logs console db-env db-up db-init db-stop db-test db-test-init
export WITH_MEMBERS

## 顯示可用指令
help:
	@awk '/^## / { description = substr($$0, 4); next } /^[a-zA-Z_-]+:/ && description { printf "  %-12s %s\n", $$1, description; description = "" }' $(MAKEFILE_LIST)

## 建立本機設定（不覆蓋既有檔案）
db-env:
	node scripts/setup-env.mjs

## 啟動 資料庫
db-up: db-env
	docker compose up -d --wait postgres

## 建立帳號，同步 contract 並填入示範資料
db-init: db-up
	node --env-file=.env --import tsx scripts/init-db.ts
	node --env-file=.env --conditions=react-server --import tsx scripts/add-members.ts --seed
	@if [ "$$WITH_MEMBERS" = 1 ]; then npm run members:add; fi

## 停止 資料庫並保留資料
db-stop:
	docker compose stop postgres

## 只在 測試資料庫執行整合測試
db-test-init: db-up
	node --env-file=.env --import tsx scripts/init-db.ts --test-only

db-test: db-test-init
	PGDATABASE=event_cms_test node --env-file=.env --conditions=react-server --import tsx tests/integration/db.integration.ts
	PGDATABASE=event_cms_test node --env-file=.env --conditions=react-server --import tsx tests/integration/event-writes.integration.ts

## 建立網站映像
build: db-env
	docker compose --profile web build web

## 啟動網站
start: db-env
	node scripts/check-port.mjs
	$(MAKE) db-init
	node --env-file=.env -e "for (const dir of [process.env.COVER_UPLOAD_DIR || '.local-media/covers', process.env.EVENT_PHOTO_UPLOAD_DIR || '.local-media/event-photos']) require('node:fs').mkdirSync(dir, {recursive:true,mode:0o700})"
	MEMOIR_UID=$$(id -u) MEMOIR_GID=$$(id -g) docker compose --profile web up -d web

## 停止網站
stop:
	docker compose --profile web stop web

## 查看網站狀態
status:
	docker compose --profile web ps web
	-lsof -nP -iTCP:$${PORT:-3000} -sTCP:LISTEN

## 查看網站日誌
logs:
	docker compose --profile web logs -f web

## 進入網站容器
console:
	docker compose --profile web exec web sh
