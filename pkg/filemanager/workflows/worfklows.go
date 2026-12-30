package workflows

import (
	"slices"
	"context"
	"fmt"
	"path"
	"strconv"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
	"github.com/cloudreve/Cloudreve/v4/pkg/cluster"
	"github.com/cloudreve/Cloudreve/v4/pkg/queue"
	"github.com/cloudreve/Cloudreve/v4/pkg/util"
)

const (
	TaskTempPath                 = "fm_workflows"
	slaveProgressRefreshInterval = 5 * time.Second
)

type NodeState struct {
	NodeID int `json:"node_id"`
	// 空盒 Sora: nodes allowed by the owner's group (empty = all).
	SoraAllowed []int `json:"sora_allowed_nodes,omitempty"`

	progress queue.Progresses
}

// allocateNode allocates a node for the task.
func allocateNode(ctx context.Context, dep dependency.Dep, state *NodeState, capability types.NodeCapability) (cluster.Node, error) {
	np, err := dep.NodePool(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get node pool: %w", err)
	}

	node, err := cluster.SoraGetNode(ctx, np, capability, state.NodeID, state.SoraAllowed)
	if err != nil {
		return nil, fmt.Errorf("failed to get node: %w", err)
	}

	state.NodeID = node.ID()
	return node, nil
}

// prepareSlaveTaskCtx prepares the context for the slave task.
func prepareSlaveTaskCtx(ctx context.Context, props *types.SlaveTaskProps) context.Context {
	ctx = context.WithValue(ctx, cluster.SlaveNodeIDCtx{}, strconv.Itoa(props.NodeID))
	ctx = context.WithValue(ctx, cluster.MasterSiteUrlCtx{}, props.MasterSiteURl)
	ctx = context.WithValue(ctx, cluster.MasterSiteVersionCtx{}, props.MasterSiteVersion)
	ctx = context.WithValue(ctx, cluster.MasterSiteIDCtx{}, props.MasterSiteID)
	return ctx
}

func prepareTempFolder(ctx context.Context, dep dependency.Dep, t queue.Task) (string, error) {
	settings := dep.SettingProvider()
	tempPath := util.DataPath(path.Join(settings.TempPath(ctx), TaskTempPath, strconv.Itoa(t.ID())))
	if err := util.CreatNestedFolder(tempPath); err != nil {
		return "", fmt.Errorf("failed to create temp folder: %w", err)
	}

	dep.Logger().Info("Temp folder created: %s", tempPath)
	return tempPath, nil
}

// 空盒 Sora: node preference passed from task creation.
type SoraNodeCtx struct{}

// SoraWithNode stores the node state (preferred node + allowed nodes) for new tasks in ctx.
func SoraWithNode(ctx context.Context, preferred int, allowed []int, allowSelect bool) context.Context {
	if !allowSelect {
		preferred = 0
	}
	if preferred > 0 && len(allowed) > 0 && !slices.Contains(allowed, preferred) {
		preferred = 0
	}
	return context.WithValue(ctx, SoraNodeCtx{}, NodeState{NodeID: preferred, SoraAllowed: allowed})
}

func soraNodeStateFromCtx(ctx context.Context) NodeState {
	if s, ok := ctx.Value(SoraNodeCtx{}).(NodeState); ok {
		return s
	}
	return NodeState{}
}
