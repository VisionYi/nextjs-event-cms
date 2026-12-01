.PHONY: setup start stop test
setup:
	docker compose --profile setup run --rm setup
start: setup
	docker compose up -d --build api
stop:
	docker compose stop
test: setup
	docker compose --profile test run --rm --build tests
