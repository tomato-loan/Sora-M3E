package user

// 空盒 Sora batch F: things done for brand-new accounts and SSO avatars.

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs/dbfs"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/manager"
	"github.com/cloudreve/Cloudreve/v4/pkg/hashid"
	"github.com/cloudreve/Cloudreve/v4/pkg/sora"
)

// SoraNewUserDefaults creates the initial share shortcuts (初始分享快捷方式,
// setting sora_default_symbolics) in the root folder of a new account. Errors
// are logged and never fail the sign-up. Must be called after the user row is
// committed (never inside a transaction).
func SoraNewUserDefaults(ctx context.Context, dep dependency.Dep, u *ent.User) {
	if u == nil || u.ID == 0 {
		return
	}
	ids := sora.LoadMisc(ctx).DefaultSymbolics
	if len(ids) == 0 {
		return
	}
	l := dep.Logger()
	uctx := context.WithValue(context.WithoutCancel(ctx), inventory.LoadUserGroup{}, true)
	nu, err := dep.UserClient().GetByID(uctx, u.ID)
	if err != nil {
		l.Warning("空盒 Sora: initial shortcuts: failed to load user %d: %s", u.ID, err)
		return
	}
	uctx = context.WithValue(uctx, inventory.UserCtx{}, nu)
	shareCtx := context.WithValue(context.WithValue(uctx, inventory.LoadShareFile{}, true), inventory.LoadShareUser{}, true)
	shares, err := dep.ShareClient().GetByIDs(shareCtx, ids)
	if err != nil {
		l.Warning("空盒 Sora: initial shortcuts: failed to load shares: %s", err)
		return
	}
	byID := map[int]*ent.Share{}
	for _, s := range shares {
		byID[s.ID] = s
	}
	m := manager.NewFileManager(dep, nu)
	defer m.Recycle()
	hasher := dep.HashIDEncoder()
	for _, id := range ids {
		s, ok := byID[id]
		if !ok || s.Edges.File == nil || s.Edges.User == nil || inventory.IsValidShare(s) != nil || s.Edges.User.ID == nu.ID {
			continue
		}
		redirect, err := fs.NewUriFromString(fs.NewShareUri(hashid.EncodeShareID(hasher, s.ID), s.Password))
		if err != nil {
			continue
		}
		t := types.FileTypeFolder
		if types.FileType(s.Edges.File.Type) == types.FileTypeFile {
			t = types.FileTypeFile
			redirect = redirect.Join(s.Edges.File.Name)
		}
		dst, err := fs.NewUriFromString(fs.NewMyUri(""))
		if err != nil {
			continue
		}
		dst = dst.Join(s.Edges.File.Name)
		if _, err := m.Create(uctx, dst, t, fs.WithMetadata(map[string]string{
			dbfs.MetadataSharedRedirect:         redirect.String(),
			dbfs.MetadataSharedOwner:           hashid.EncodeUserID(hasher, s.Edges.User.ID),
		})); err != nil {
			l.Warning("空盒 Sora: initial shortcut for share %d (user %d): %s", s.ID, nu.ID, err)
		}
	}
}

// SoraSetAvatarFromURL downloads an image (third-party sign-in avatar) and makes
// it the user's site avatar.
func SoraSetAvatarFromURL(ctx context.Context, dep dependency.Dep, u *ent.User, src string) error {
	if !strings.HasPrefix(src, "https://") && !strings.HasPrefix(src, "http://") {
		return fmt.Errorf("unsupported avatar url")
	}
	cctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodGet, src, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Cloudreve-Sora/avatar")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("avatar download: HTTP %d", resp.StatusCode)
	}
	max := dep.SettingProvider().AvatarProcess(ctx).MaxFileSize
	if max <= 0 || max > 8<<20 {
		max = 8 << 20
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, max+1))
	if err != nil {
		return err
	}
	if int64(len(data)) > max {
		return fmt.Errorf("avatar too large")
	}
	ct := http.DetectContentType(data)
	if !strings.HasPrefix(ct, "image/") {
		return fmt.Errorf("not an image")
	}
	return updateAvatarFile(ctx, u, ct, bytes.NewReader(data), dep.SettingProvider().AvatarProcess(ctx))
}
