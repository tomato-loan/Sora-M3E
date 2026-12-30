package workflows

// 空盒 Sora: storage policy relocation (迁移存储策略) task.

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"path"
	"path/filepath"
	"slices"
	"sync/atomic"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	ententity "github.com/cloudreve/Cloudreve/v4/ent/entity"
	entfile "github.com/cloudreve/Cloudreve/v4/ent/file"
	"github.com/cloudreve/Cloudreve/v4/ent/task"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/manager"
	"github.com/cloudreve/Cloudreve/v4/pkg/hashid"
	"github.com/cloudreve/Cloudreve/v4/pkg/logging"
	"github.com/cloudreve/Cloudreve/v4/pkg/queue"
	"github.com/cloudreve/Cloudreve/v4/pkg/util"
)

type (
	SoraRelocateTask struct {
		*queue.DBTask

		l        logging.Logger
		state    *SoraRelocateTaskState
		progress queue.Progresses
	}
	SoraRelocateTaskState struct {
		Src         []string `json:"src,omitempty"`
		FileIDs     []int    `json:"file_ids,omitempty"`
		DstPolicyID int      `json:"dst_policy_id"`
		Phase       string   `json:"phase,omitempty"`
		Total       int      `json:"total"`
		Relocated   int      `json:"relocated"`
		Skipped     int      `json:"skipped"`
		Failed      int      `json:"failed"`
		LastError   string   `json:"last_error,omitempty"`
	}
	soraRelocItem struct {
		id    int
		owner int
		name  string
		dir   string
	}
)

func init() {
	queue.RegisterResumableTaskFactory(queue.RelocateTaskType, NewSoraRelocateTaskFromModel)
}

// NewSoraRelocateTask creates a relocation task. src are file URIs, fileIDs (admin only) raw file IDs.
func NewSoraRelocateTask(ctx context.Context, u *ent.User, src []string, fileIDs []int, dstPolicyID int) (queue.Task, error) {
	state := &SoraRelocateTaskState{Src: src, FileIDs: fileIDs, DstPolicyID: dstPolicyID}
	stateBytes, err := json.Marshal(state)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal state: %w", err)
	}
	return &SoraRelocateTask{
		DBTask: &queue.DBTask{
			Task: &ent.Task{
				Type:          queue.RelocateTaskType,
				CorrelationID: logging.CorrelationID(ctx),
				PrivateState:  string(stateBytes),
				PublicState:   &types.TaskPublicState{},
			},
			DirectOwner: u,
		},
	}, nil
}

func NewSoraRelocateTaskFromModel(t *ent.Task) queue.Task {
	return &SoraRelocateTask{DBTask: &queue.DBTask{Task: t}}
}

func (m *SoraRelocateTask) Do(ctx context.Context) (task.Status, error) {
	dep := dependency.FromContext(ctx)
	m.l = dep.Logger()
	m.Lock()
	if m.progress == nil {
		m.progress = make(queue.Progresses)
	}
	m.Unlock()

	state := &SoraRelocateTaskState{}
	if err := json.Unmarshal([]byte(m.State()), state); err != nil {
		return task.StatusError, fmt.Errorf("failed to unmarshal state: %w", err)
	}
	m.state = state
	next, err := m.run(ctx, dep)

	b, mErr := json.Marshal(m.state)
	if mErr != nil {
		return task.StatusError, fmt.Errorf("failed to marshal state: %w", mErr)
	}
	m.Lock()
	m.Task.PrivateState = string(b)
	m.Unlock()
	return next, err
}

func (m *SoraRelocateTask) run(ctx context.Context, dep dependency.Dep) (task.Status, error) {
	user := inventory.UserFromContext(ctx)
	client := dep.DBClient()
	sc := dep.StoragePolicyClient()
	dst, err := sc.GetPolicyByID(ctx, m.state.DstPolicyID)
	if err != nil {
		return task.StatusError, fmt.Errorf("failed to get destination policy: %s (%w)", err, queue.CriticalErr)
	}
	dstIDs := inventory.SoraLBChildIDs(dst)

	fm := manager.NewFileManager(dep, user)
	defer fm.Recycle()

	// Phase 1: index files
	m.state.Phase = ""
	items := []soraRelocItem{}
	seen := map[int]bool{}
	for _, s := range m.state.Src {
		uri, err := fs.NewUriFromString(s)
		if err != nil {
			m.state.Failed++
			m.state.LastError = err.Error()
			continue
		}
		err = fm.Walk(ctx, uri, math.MaxInt, func(f fs.File, level int) error {
			if f.Type() == types.FileTypeFile && !seen[f.ID()] {
				seen[f.ID()] = true
				dir := ""
				if u := f.Uri(false); u != nil {
					dir = u.Dir()
				}
				items = append(items, soraRelocItem{f.ID(), f.OwnerID(), f.Name(), dir})
			}
			return nil
		})
		if err != nil {
			m.state.Failed++
			m.state.LastError = fmt.Sprintf("walk %s: %s", s, err)
		}
	}
	pending := slices.Clone(m.state.FileIDs)
	for len(pending) > 0 {
		batch := pending[:min(500, len(pending))]
		pending = pending[len(batch):]
		files, err := client.File.Query().Where(entfile.IDIn(batch...)).All(ctx)
		if err != nil {
			return task.StatusError, fmt.Errorf("failed to query files: %w", err)
		}
		for _, f := range files {
			if f.Type == int(types.FileTypeFolder) {
				children, err := client.File.Query().Where(entfile.FileChildren(f.ID)).IDs(ctx)
				if err == nil {
					pending = append(pending, children...)
				}
			} else if !seen[f.ID] {
				seen[f.ID] = true
				items = append(items, soraRelocItem{f.ID, f.OwnerID, f.Name, ""})
			}
		}
	}

	// collect entities
	type job struct {
		e  *ent.Entity
		it soraRelocItem
	}
	jobs := []job{}
	seenEntity := map[int]bool{}
	for _, it := range items {
		es, err := client.Entity.Query().Where(ententity.HasFileWith(entfile.ID(it.id))).All(ctx)
		if err != nil {
			m.state.Failed++
			m.state.LastError = err.Error()
			continue
		}
		for _, e := range es {
			if !seenEntity[e.ID] {
				seenEntity[e.ID] = true
				jobs = append(jobs, job{e, it})
			}
		}
	}

	m.state.Phase = "transfer"
	m.state.Total = len(jobs)
	m.Lock()
	m.progress[ProgressTypeRelocateTransferCount] = &queue.Progress{Total: int64(len(jobs))}
	m.Unlock()

	for _, j := range jobs {
		moved, err := m.relocate(ctx, fm, client, sc, dst, dstIDs, j.e, j.it)
		atomic.AddInt64(&m.progress[ProgressTypeRelocateTransferCount].Current, 1)
		if err != nil {
			m.l.Warning("Failed to relocate entity %d: %s", j.e.ID, err)
			m.state.Failed++
			m.state.LastError = err.Error()
		} else if moved {
			m.state.Relocated++
		} else {
			m.state.Skipped++
		}
	}

	m.state.Phase = "finish"
	_ = dep.KV().Delete(manager.EntityUrlCacheKeyPrefix)
	if m.state.Failed > 0 {
		return task.StatusError, fmt.Errorf("%d item(s) failed to relocate, last error: %s", m.state.Failed, m.state.LastError)
	}
	return task.StatusCompleted, nil
}

func (m *SoraRelocateTask) relocate(ctx context.Context, fm manager.FileManager, client *ent.Client, sc inventory.StoragePolicyClient,
	dst *ent.StoragePolicy, dstIDs []int, e *ent.Entity, it soraRelocItem) (bool, error) {
	if slices.Contains(dstIDs, e.StoragePolicyEntities) || e.UploadSessionID != nil {
		return false, nil
	}
	if e.Props != nil && e.Props.EncryptMetadata != nil {
		return false, fmt.Errorf("entity %d is encrypted, relocation is not supported", e.ID)
	}
	target, err := inventory.SoraResolveLoadBalance(ctx, sc, dst)
	if err != nil {
		return false, err
	}
	srcPolicy, err := sc.GetPolicyByID(ctx, e.StoragePolicyEntities)
	if err != nil {
		return false, fmt.Errorf("source policy: %w", err)
	}
	srcDriver, err := fm.GetStorageDriver(ctx, srcPolicy)
	if err != nil {
		return false, err
	}
	dstDriver, err := fm.GetStorageDriver(ctx, target)
	if err != nil {
		return false, err
	}
	es, err := fm.GetEntitySource(ctx, 0, fs.WithEntity(fs.NewEntity(e)), fs.WithPolicy(srcPolicy))
	if err != nil {
		return false, fmt.Errorf("open source: %w", err)
	}
	defer es.Close()

	now := time.Now()
	dir := util.ReplaceMagicVar(filepath.ToSlash(target.DirNameRule), fs.Separator, true, false, now, it.owner, it.name, it.dir, "")
	name := util.ReplaceMagicVar(target.FileNameRule, fs.Separator, false, false, now, it.owner, it.name, it.dir, "")
	savePath := path.Join(path.Clean(dir), name)

	baseUri, _ := fs.NewUriFromString(fs.NewMyUri(""))
	req := &fs.UploadRequest{
		Props: &fs.UploadProps{
			Uri:      baseUri.Join(it.name),
			Size:     e.Size,
			SavePath: savePath,
		},
		File:   io.NopCloser(es),
		Seeker: es,
	}
	if err := dstDriver.Put(ctx, req); err != nil {
		return false, fmt.Errorf("upload to %q: %w", target.Name, err)
	}

	if err := client.Entity.UpdateOneID(e.ID).SetSource(savePath).SetStoragePolicyEntities(target.ID).Exec(ctx); err != nil {
		_, _ = dstDriver.Delete(ctx, savePath)
		return false, fmt.Errorf("update entity: %w", err)
	}
	if err := client.File.Update().Where(entfile.PrimaryEntity(e.ID)).SetStoragePolicyFiles(target.ID).Exec(ctx); err != nil {
		m.l.Warning("Failed to update file policy for entity %d: %s", e.ID, err)
	}
	if _, err := srcDriver.Delete(ctx, e.Source); err != nil {
		m.l.Warning("Failed to delete old blob %q of entity %d: %s", e.Source, e.ID, err)
	}
	m.l.Info("Entity %d relocated from policy %d to %d (%s)", e.ID, srcPolicy.ID, target.ID, savePath)
	return true, nil
}

func (m *SoraRelocateTask) Progress(ctx context.Context) queue.Progresses {
	m.Lock()
	defer m.Unlock()
	return m.progress
}

func (m *SoraRelocateTask) Summarize(hasher hashid.Encoder) *queue.Summary {
	if m.state == nil {
		if err := json.Unmarshal([]byte(m.State()), &m.state); err != nil {
			return nil
		}
	}
	return &queue.Summary{
		Phase: m.state.Phase,
		Props: map[string]any{
			SummaryKeySrcMultiple:    m.state.Src,
			SummaryKeySrcDstPolicyID: hashid.EncodePolicyID(hasher, m.state.DstPolicyID),
			SummaryKeyFailed:         m.state.Failed,
			SummaryKeyTotal:          m.state.Total,
		},
	}
}
