package sora

import (
	"context"
	"database/sql"
	"path/filepath"
	"testing"
	"time"

	_ "modernc.org/sqlite"
)

func setClock(t time.Time) { now = func() time.Time { return t } }

func TestDayBoundaryAndStreak(t *testing.T) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	SetDB(db, "sqlite")
	ctx := context.Background()
	if err := Init(ctx); err != nil {
		t.Fatal(err)
	}
	defer func() { now = time.Now }()

	// 2026-12-27 23:59:30 Asia/Shanghai == 15:59:30 UTC
	setClock(time.Date(2026, 12, 27, 15, 59, 30, 0, time.UTC))
	if Today() != "2026-12-27" {
		t.Fatalf("today %s", Today())
	}
	if got := NextReset().UTC(); !got.Equal(time.Date(2026, 12, 27, 16, 0, 0, 0, time.UTC)) {
		t.Fatalf("next reset %s", got)
	}
	if err := Checkin(ctx, 1, 10*MB); err != nil {
		t.Fatal(err)
	}
	if err := Checkin(ctx, 1, 10*MB); err != ErrAlreadyCheckedIn {
		t.Fatalf("want dup error, got %v", err)
	}
	// one minute later it's a new day in Shanghai
	setClock(time.Date(2026, 12, 27, 16, 0, 30, 0, time.UTC))
	st, _ := Status(ctx, 1)
	if st.CheckedIn || st.Today != "2026-12-28" || st.Streak != 1 {
		t.Fatalf("after midnight %+v", st)
	}
	if err := Checkin(ctx, 1, 20*MB); err != nil {
		t.Fatal(err)
	}
	st, _ = Status(ctx, 1)
	if !st.CheckedIn || st.Streak != 2 || st.TotalBonus != 30*MB || BonusBytes(1) != 30*MB {
		t.Fatalf("day 2 %+v", st)
	}
	// skip a day: streak resets
	setClock(time.Date(2026, 12, 29, 16, 0, 30, 0, time.UTC)) // 12-30 CST
	st, _ = Status(ctx, 1)
	if st.Streak != 0 {
		t.Fatalf("gap streak %+v", st)
	}
	// reload cache from DB
	if err := Init(ctx); err != nil || BonusBytes(1) != 30*MB {
		t.Fatalf("reload %v %d", err, BonusBytes(1))
	}
	for i := 0; i < 200; i++ {
		b := RandomBonus(10, 100)
		if b < 10*MB || b > 100*MB || b%MB != 0 {
			t.Fatalf("bonus %d", b)
		}
	}
	if RandomBonus(5, 5) != 5*MB || RandomBonus(50, 10) < 10*MB {
		t.Fatal("edge bonus")
	}
}
