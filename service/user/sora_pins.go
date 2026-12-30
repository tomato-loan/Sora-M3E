package user

import (
	"context"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs"
	"github.com/cloudreve/Cloudreve/v4/pkg/hashid"
)

// ApplyGroupPins 空盒 Sora: prepends the user group's default pinned shares to
// the user's own pins. Group pins are marked fixed and cannot be unpinned.
func ApplyGroupPins(ctx context.Context, dep dependency.Dep, u *ent.User, res *User) {
	if u == nil || u.ID == 0 || res == nil || u.Edges.Group == nil || u.Edges.Group.Settings == nil ||
		len(u.Edges.Group.Settings.DefaultPinned) == 0 {
		return
	}

	shareCtx := context.WithValue(ctx, inventory.LoadShareFile{}, true)
	shares, err := dep.ShareClient().GetByIDs(shareCtx, u.Edges.Group.Settings.DefaultPinned)
	if err != nil {
		return
	}

	byID := make(map[int]*ent.Share, len(shares))
	for _, s := range shares {
		byID[s.ID] = s
	}

	pins := make([]types.PinedFile, 0, len(shares)+len(res.Pined))
	seen := map[string]bool{}
	for _, id := range u.Edges.Group.Settings.DefaultPinned {
		s, ok := byID[id]
		if !ok || (s.Expires != nil && s.Expires.Before(time.Now())) {
			continue
		}
		uri, err := fs.NewUriFromString(fs.NewShareUri(hashid.EncodeShareID(dep.HashIDEncoder(), s.ID), s.Password))
		if err != nil {
			continue
		}
		name := ""
		if s.Edges.File != nil {
			name = s.Edges.File.Name
		}
		uriStr := uri.String()
		if seen[uriStr] {
			continue
		}
		seen[uriStr] = true
		pins = append(pins, types.PinedFile{Uri: uriStr, Name: name, Fixed: true})
	}

	for _, p := range res.Pined {
		if !seen[p.Uri] {
			pins = append(pins, p)
		}
	}
	res.Pined = pins
}
