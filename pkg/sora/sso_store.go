package sora

// 空盒 Sora: third-party account bindings (sora_sso_bindings).

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

type SSOBinding struct {
	ID        int64     `json:"-"`
	Provider  string    `json:"provider"`
	Subject   string    `json:"-"`
	UserID    int       `json:"-"`
	Name      string    `json:"name"`
	Email     string    `json:"email,omitempty"`
	Avatar    string    `json:"avatar,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

var ErrSSOBindingExists = errors.New("sso binding exists")

func initSSOTables(ctx context.Context, pk string) error {
	q := fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_sso_bindings (
		id %s,
		provider VARCHAR(32) NOT NULL,
		subject VARCHAR(255) NOT NULL,
		user_id BIGINT NOT NULL,
		name VARCHAR(255) NOT NULL DEFAULT '',
		email VARCHAR(255) NOT NULL DEFAULT '',
		avatar VARCHAR(1024) NOT NULL DEFAULT '',
		created_at BIGINT NOT NULL,
		UNIQUE (provider, subject),
		UNIQUE (user_id, provider)
	)`, pk)
	if _, err := exec(ctx, q); err != nil {
		return fmt.Errorf("sora: create sso table: %w", err)
	}
	if s.dialect != "mysql" {
		if _, err := exec(ctx, `CREATE INDEX IF NOT EXISTS idx_sora_sso_user ON sora_sso_bindings (user_id)`); err != nil {
			return fmt.Errorf("sora: create sso index: %w", err)
		}
	}
	return nil
}

const ssoCols = `id, provider, subject, user_id, name, email, avatar, created_at`

func scanBinding(sc interface{ Scan(...any) error }) (*SSOBinding, error) {
	b := &SSOBinding{}
	var ts int64
	if err := sc.Scan(&b.ID, &b.Provider, &b.Subject, &b.UserID, &b.Name, &b.Email, &b.Avatar, &ts); err != nil {
		return nil, err
	}
	b.CreatedAt = time.Unix(ts, 0)
	return b, nil
}

// SSOFindBinding returns the binding of a provider identity, or nil.
func SSOFindBinding(ctx context.Context, provider, subject string) (*SSOBinding, error) {
	if s.db == nil {
		return nil, ErrNotReady
	}
	b, err := scanBinding(queryRow(ctx, `SELECT `+ssoCols+` FROM sora_sso_bindings WHERE provider = ? AND subject = ?`, provider, subject))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return b, err
}

// SSOUserBindings lists a user's bindings.
func SSOUserBindings(ctx context.Context, uid int) ([]SSOBinding, error) {
	if s.db == nil {
		return nil, ErrNotReady
	}
	rows, err := query(ctx, `SELECT `+ssoCols+` FROM sora_sso_bindings WHERE user_id = ? ORDER BY id`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	res := []SSOBinding{}
	for rows.Next() {
		b, err := scanBinding(rows)
		if err != nil {
			return nil, err
		}
		res = append(res, *b)
	}
	return res, rows.Err()
}

// SSOBind stores a binding; ErrSSOBindingExists if the identity or the user's slot is taken.
func SSOBind(ctx context.Context, uid int, id *SSOIdentity) error {
	if s.db == nil {
		return ErrNotReady
	}
	if b, err := SSOFindBinding(ctx, id.Provider, id.Subject); err != nil {
		return err
	} else if b != nil {
		return ErrSSOBindingExists
	}
	var n int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_sso_bindings WHERE user_id = ? AND provider = ?`, uid, id.Provider).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return ErrSSOBindingExists
	}
	_, err := exec(ctx, `INSERT INTO sora_sso_bindings (provider, subject, user_id, name, email, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id.Provider, trunc(id.Subject, 255), uid, trunc(id.Name, 255), trunc(id.Email, 255), trunc(id.Avatar, 1024), time.Now().Unix())
	return err
}

// SSOUnbind removes a user's binding for a provider.
func SSOUnbind(ctx context.Context, uid int, provider string) (int64, error) {
	if s.db == nil {
		return 0, ErrNotReady
	}
	r, err := exec(ctx, `DELETE FROM sora_sso_bindings WHERE user_id = ? AND provider = ?`, uid, provider)
	if err != nil {
		return 0, err
	}
	return r.RowsAffected()
}

// SSODeleteBindingByID removes a stale binding (its user is gone).
func SSODeleteBindingByID(ctx context.Context, id int64) {
	if s.db != nil {
		_, _ = exec(ctx, `DELETE FROM sora_sso_bindings WHERE id = ?`, id)
	}
}
