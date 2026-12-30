package controllers

// 空盒 Sora: multiple storage policies per group, folder storage policy, storage policy
// relocation (迁移存储策略) and user node selection.

import (
	"slices"
	"strconv"

	"github.com/cloudreve/Cloudreve/v4/application/constants"
	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
	"github.com/cloudreve/Cloudreve/v4/pkg/cluster"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs/dbfs"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/manager"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/workflows"
	"github.com/cloudreve/Cloudreve/v4/pkg/hashid"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/cloudreve/Cloudreve/v4/service/explorer"
	"github.com/gin-gonic/gin"
)

func soraIsAdminUser(u *ent.User) bool {
	return u != nil && u.Edges.Group != nil && u.Edges.Group.Permissions.Enabled(int(types.GroupPermissionIsAdmin))
}

// SoraListPolicies GET /sora/policies
func SoraListPolicies(c *gin.Context) {
	dep := dependency.FromContext(c)
	u := inventory.UserFromContext(c)
	hasher := dep.HashIDEncoder()
	res := []*explorer.StoragePolicy{}
	for _, id := range inventory.SoraGroupPolicyIDs(u.Edges.Group) {
		if p, err := dep.StoragePolicyClient().GetPolicyByID(c, id); err == nil {
			res = append(res, explorer.BuildStoragePolicy(p, hasher))
		}
	}
	isAdmin := soraIsAdminUser(u)
	s := u.Edges.Group.Settings
	data := gin.H{
		"policies":    res,
		"migrate":     isAdmin || (s != nil && s.SoraMigratePolicy),
		"select_node": s != nil && s.SoraSelectNode,
	}
	if isAdmin {
		all := []*explorer.StoragePolicy{}
		if ps, err := dep.DBClient().StoragePolicy.Query().All(c); err == nil {
			for _, p := range ps {
				all = append(all, explorer.BuildStoragePolicy(p, hasher))
			}
		}
		data["all_policies"] = all
	}
	c.JSON(200, serializer.Response{Data: data})
}

type soraFolderPolicyReq struct {
	Uri      string `json:"uri" binding:"required"`
	PolicyID string `json:"policy_id"`
}

// SoraSetFolderPolicy PUT /sora/policy/folder
func SoraSetFolderPolicy(c *gin.Context) {
	var req soraFolderPolicyReq
	if err := c.ShouldBindJSON(&req); err != nil {
		soraFail(c, serializer.CodeParamErr, "Invalid request", err)
		return
	}
	dep := dependency.FromContext(c)
	u := inventory.UserFromContext(c)
	uri, err := fs.NewUriFromString(req.Uri)
	if err != nil || uri.FileSystem() != constants.FileSystemMy {
		soraFail(c, serializer.CodeParamErr, "Invalid uri", err)
		return
	}
	m := manager.NewFileManager(dep, u)
	defer m.Recycle()
	f, err := m.Get(c, uri, dbfs.WithRequiredCapabilities(dbfs.NavigatorCapabilityUpdateMetadata))
	if err != nil {
		c.JSON(200, serializer.Err(c, err))
		return
	}
	if f.Type() != types.FileTypeFolder {
		soraFail(c, serializer.CodeParamErr, "Only folders can have a storage policy", nil)
		return
	}
	owner := u
	if f.OwnerID() != u.ID {
		if !soraIsAdminUser(u) {
			soraFail(c, serializer.CodeNoPermissionErr, "Not the owner", nil)
			return
		}
		owner, err = dep.UserClient().GetLoginUserByID(c, f.OwnerID())
		if err != nil {
			soraFail(c, serializer.CodeDBError, "Failed to get owner", err)
			return
		}
	}
	upd := dep.DBClient().File.UpdateOneID(f.ID())
	if req.PolicyID == "" {
		upd.ClearStoragePolicyFiles()
	} else {
		pid, err := dep.HashIDEncoder().Decode(req.PolicyID, hashid.PolicyID)
		if err != nil {
			soraFail(c, serializer.CodeParamErr, "Invalid policy id", err)
			return
		}
		if !slices.Contains(inventory.SoraGroupPolicyIDs(owner.Edges.Group), pid) {
			soraFail(c, serializer.CodeNoPermissionErr, "Storage policy is not available for this user", nil)
			return
		}
		upd.SetStoragePolicyFiles(pid)
	}
	if err := upd.Exec(c); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to update folder", err)
		return
	}
	c.JSON(200, serializer.Response{})
}

type soraRelocateReq struct {
	Src         []string `json:"src"`
	FileIDs     []int    `json:"file_ids"`
	DstPolicyID string   `json:"dst_policy_id" binding:"required"`
}

func soraCreateRelocate(c *gin.Context, admin bool) {
	var req soraRelocateReq
	if err := c.ShouldBindJSON(&req); err != nil {
		soraFail(c, serializer.CodeParamErr, "Invalid request", err)
		return
	}
	dep := dependency.FromContext(c)
	u := inventory.UserFromContext(c)
	hasher := dep.HashIDEncoder()
	isAdmin := soraIsAdminUser(u)
	s := u.Edges.Group.Settings
	if !isAdmin && (s == nil || !s.SoraMigratePolicy) {
		soraFail(c, serializer.CodeGroupNotAllowed, "Group not allowed to migrate storage policy", nil)
		return
	}
	pid, err := hasher.Decode(req.DstPolicyID, hashid.PolicyID)
	if err != nil {
		if n, e2 := strconv.Atoi(req.DstPolicyID); e2 == nil && admin {
			pid = n
		} else {
			soraFail(c, serializer.CodeParamErr, "Invalid policy id", err)
			return
		}
	}
	if _, err := dep.StoragePolicyClient().GetPolicyByID(c, pid); err != nil {
		soraFail(c, serializer.CodeParamErr, "Policy not found", err)
		return
	}
	fileIDs := []int{}
	if admin {
		fileIDs = req.FileIDs
		req.Src = nil
	}
	if len(req.Src) == 0 && len(fileIDs) == 0 {
		soraFail(c, serializer.CodeParamErr, "No source files", nil)
		return
	}
	if len(req.Src) > 0 {
		m := manager.NewFileManager(dep, u)
		defer m.Recycle()
		ownerChecked := map[int]bool{}
		for _, src := range req.Src {
			uri, err := fs.NewUriFromString(src)
			if err != nil || uri.FileSystem() != constants.FileSystemMy {
				soraFail(c, serializer.CodeParamErr, "Invalid source uri", err)
				return
			}
			f, err := m.Get(c, uri)
			if err != nil {
				c.JSON(200, serializer.Err(c, err))
				return
			}
			if f.OwnerID() != u.ID && !isAdmin {
				soraFail(c, serializer.CodeNoPermissionErr, "Not the owner", nil)
				return
			}
			if !isAdmin && !ownerChecked[f.OwnerID()] {
				if !slices.Contains(inventory.SoraGroupPolicyIDs(u.Edges.Group), pid) {
					soraFail(c, serializer.CodeNoPermissionErr, "Storage policy is not available for this user", nil)
					return
				}
				ownerChecked[f.OwnerID()] = true
			}
		}
	}
	t, err := workflows.NewSoraRelocateTask(c, u, req.Src, fileIDs, pid)
	if err != nil {
		soraFail(c, serializer.CodeCreateTaskError, "Failed to create task", err)
		return
	}
	if err := dep.IoIntenseQueue(c).QueueTask(c, t); err != nil {
		soraFail(c, serializer.CodeCreateTaskError, "Failed to queue task", err)
		return
	}
	c.JSON(200, serializer.Response{Data: explorer.BuildTaskResponse(t, nil, hasher)})
}

// SoraRelocate POST /sora/relocate
func SoraRelocate(c *gin.Context) { soraCreateRelocate(c, false) }

// SoraAdminRelocate POST /admin/sora/relocate (file_ids)
func SoraAdminRelocate(c *gin.Context) { soraCreateRelocate(c, true) }

// SoraListNodes GET /sora/nodes?capability=3
func SoraListNodes(c *gin.Context) {
	dep := dependency.FromContext(c)
	u := inventory.UserFromContext(c)
	s := u.Edges.Group.Settings
	if s == nil || !s.SoraSelectNode {
		c.JSON(200, serializer.Response{Data: gin.H{"enabled": false, "nodes": []any{}}})
		return
	}
	capability, _ := strconv.Atoi(c.Query("capability"))
	np, err := dep.NodePool(c)
	if err != nil {
		soraFail(c, serializer.CodeInternalSetting, "Node pool unavailable", err)
		return
	}
	nodes := []gin.H{}
	for _, n := range cluster.SoraListNodes(np, types.NodeCapability(capability), s.SoraNodes) {
		nodes = append(nodes, gin.H{"id": n.ID(), "name": n.Name()})
	}
	c.JSON(200, serializer.Response{Data: gin.H{"enabled": true, "nodes": nodes}})
}
