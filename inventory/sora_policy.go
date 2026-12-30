package inventory

// 空盒 Sora: multiple storage policies per group and load balance storage policy helpers.

import (
	"context"
	"fmt"
	"math/rand"
	"slices"

	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
)

// SoraGroupPolicyIDs returns the storage policies available to a group, default first.
func SoraGroupPolicyIDs(g *ent.Group) []int {
	ids := []int{}
	if g == nil {
		return ids
	}
	if g.StoragePolicyID > 0 {
		ids = append(ids, g.StoragePolicyID)
	} else if g.Edges.StoragePolicies != nil && g.Edges.StoragePolicies.ID > 0 {
		ids = append(ids, g.Edges.StoragePolicies.ID)
	}
	if g.Settings != nil {
		for _, id := range g.Settings.SoraPolicies {
			if id > 0 && !slices.Contains(ids, id) {
				ids = append(ids, id)
			}
		}
	}
	return ids
}

// SoraLBChildIDs returns child policy IDs of a load balance policy (or the policy itself).
func SoraLBChildIDs(p *ent.StoragePolicy) []int {
	if p == nil {
		return nil
	}
	if p.Type != types.PolicyTypeLoadBalance {
		return []int{p.ID}
	}
	res := []int{}
	if p.Settings != nil {
		for _, c := range p.Settings.SoraLBChildren {
			res = append(res, c.PolicyID)
		}
	}
	return res
}

// SoraResolveLoadBalance picks a child policy (weighted random) when p is a load balance policy.
func SoraResolveLoadBalance(ctx context.Context, c StoragePolicyClient, p *ent.StoragePolicy) (*ent.StoragePolicy, error) {
	if p == nil || p.Type != types.PolicyTypeLoadBalance {
		return p, nil
	}
	type cand struct {
		p *ent.StoragePolicy
		w int
	}
	cands := []cand{}
	total := 0
	if p.Settings != nil {
		for _, ch := range p.Settings.SoraLBChildren {
			if ch.PolicyID == p.ID {
				continue
			}
			cp, err := c.GetPolicyByID(ctx, ch.PolicyID)
			if err != nil || cp.Type == types.PolicyTypeLoadBalance {
				continue
			}
			w := max(1, ch.Weight)
			total += w
			cands = append(cands, cand{cp, w})
		}
	}
	if len(cands) == 0 {
		return nil, fmt.Errorf("load balance policy %q has no available child policy", p.Name)
	}
	r := rand.Intn(total)
	for _, cd := range cands {
		if r < cd.w {
			return cd.p, nil
		}
		r -= cd.w
	}
	return cands[len(cands)-1].p, nil
}
