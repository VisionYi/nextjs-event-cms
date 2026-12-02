.PHONY: setup start stop test write
setup:
	docker compose --profile setup run --rm setup
start: setup
	ENABLE_LOCAL_API_WRITES=false docker compose up -d --build api
write: setup
	ENABLE_LOCAL_API_WRITES=true docker compose up -d --build api
stop:
	docker compose stop
test: setup
	docker compose --profile test run --rm --build tests
