.PHONY: check run build test-busy test-idle test-status clean

check:
	cargo check --manifest-path src-tauri/Cargo.toml

run:
	cargo run --manifest-path src-tauri/Cargo.toml

build:
	cargo build --release --manifest-path src-tauri/Cargo.toml

test-busy:
	curl -s -X POST "http://127.0.0.1:47821/busy?session=manual"

test-idle:
	curl -s -X POST "http://127.0.0.1:47821/idle?session=manual"

test-status:
	curl -s "http://127.0.0.1:47821/status"

clean:
	cargo clean --manifest-path src-tauri/Cargo.toml
