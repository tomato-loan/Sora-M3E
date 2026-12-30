package cluster

// 空盒 Sora: allowed nodes per group and user node selection.

import (
	"context"
	"fmt"
	"slices"

	"github.com/cloudreve/Cloudreve/v4/inventory/types"
)

// SoraGetNode picks a node with capability among allowed (empty = all), preferring `preferred`.
func SoraGetNode(ctx context.Context, np NodePool, capability types.NodeCapability, preferred int, allowed []int) (Node, error) {
	wp, ok := np.(*weightedNodePool)
	if !ok || len(allowed) == 0 {
		return np.Get(ctx, capability, preferred)
	}
	wp.lock.Lock()
	defer wp.lock.Unlock()
	cands := []*nodeItem{}
	for _, n := range wp.nodes[capability] {
		if slices.Contains(allowed, n.node.ID()) {
			cands = append(cands, n)
		}
	}
	if len(cands) == 0 {
		return nil, fmt.Errorf("no allowed node found with capability %d: %w", capability, ErrNoAvailableNode)
	}
	if preferred > 0 {
		for _, n := range cands {
			if n.node.ID() == preferred {
				return n.node, nil
			}
		}
	}
	var maxNode *nodeItem
	total := 0
	for _, item := range cands {
		item.current += max(1, item.weight)
		total += max(1, item.weight)
		if maxNode == nil || item.current > maxNode.current {
			maxNode = item
		}
	}
	maxNode.current -= total
	return maxNode.node, nil
}

// SoraListNodes lists active nodes with capability among allowed (empty = all).
func SoraListNodes(np NodePool, capability types.NodeCapability, allowed []int) []Node {
	wp, ok := np.(*weightedNodePool)
	if !ok {
		return nil
	}
	wp.lock.RLock()
	defer wp.lock.RUnlock()
	res := []Node{}
	for _, n := range wp.nodes[capability] {
		if len(allowed) == 0 || slices.Contains(allowed, n.node.ID()) {
			res = append(res, n.node)
		}
	}
	return res
}
