-- 001: Đăng nhập nội bộ cho USERS + bảng phiên đăng nhập (lưu trong PostgreSQL).
-- Chưa có vai trò/phân công kho: sẽ thêm ở migration sau (user_roles, user_warehouses).
-- external_subject vẫn là định danh ổn định theo Chương 6; tài khoản nội bộ dùng dạng 'local:<username>'.

ALTER TABLE users
    ADD COLUMN username VARCHAR(50),
    ADD COLUMN password_hash VARCHAR(255),
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN last_login_at TIMESTAMPTZ,
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Bản ghi có sẵn (nếu có) lấy username từ external_subject; chưa có mật khẩu nên chưa đăng nhập được.
UPDATE users
SET username = left(lower(regexp_replace(external_subject, '[^A-Za-z0-9._-]', '_', 'g')), 50)
WHERE username IS NULL;

ALTER TABLE users
    ALTER COLUMN username SET NOT NULL,
    ADD CONSTRAINT ck_users_03 CHECK (username ~ '^[a-z0-9._-]{3,50}$'),
    ADD CONSTRAINT ck_users_04 CHECK (status IN ('ACTIVE', 'INACTIVE')),
    ADD CONSTRAINT ck_users_05 CHECK (password_hash IS NULL OR btrim(password_hash) <> '');

CREATE UNIQUE INDEX uq_users_username ON users (username);

CREATE TRIGGER trg_touch_users
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- id = SHA-256 (hex) của token trong cookie; token gốc không lưu trong DB.
CREATE TABLE user_sessions (
    id CHAR(64) NOT NULL,
    user_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    user_agent VARCHAR(255),
    ip_address VARCHAR(45),
    PRIMARY KEY (id),
    CONSTRAINT fk_user_sessions_users FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_user_sessions_01 CHECK (id ~ '^[0-9a-f]{64}$'),
    CONSTRAINT ck_user_sessions_02 CHECK (expires_at > created_at)
);

CREATE INDEX ix_user_sessions_user ON user_sessions (user_id);
CREATE INDEX ix_user_sessions_expires ON user_sessions (expires_at);
