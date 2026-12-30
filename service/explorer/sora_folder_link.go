package explorer

// 空盒 Sora: folder direct links. /f/:id/:name/ lists the folder,
// /f/:id/:name/<sub path> redirects to the file under it.

import (
	"context"
	"fmt"
	"html"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/inventory/types"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/manager"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/gin-gonic/gin"
)

func redirectFolderDirectLink(c *gin.Context, ctx context.Context, dl *ent.DirectLink, download bool) error {
	dep := dependency.FromContext(c)
	settings := dep.SettingProvider()
	notFound := serializer.NewError(serializer.CodeNotFound, "direct link not found", nil)

	folder := dl.Edges.File
	owner := folder.Edges.Owner
	if owner == nil || owner.Status != user.StatusActive || owner.Edges.Group == nil {
		return notFound
	}
	group := owner.Edges.Group
	if !group.Permissions.Enabled(int(types.GroupPermissionFolderDirectLink)) ||
		group.Settings == nil || !group.Settings.RedirectedSource {
		return notFound
	}

	fileClient := dep.FileClient()
	cur := folder
	subPath := strings.Trim(c.Param("path"), "/")
	if subPath != "" {
		for _, seg := range strings.Split(subPath, "/") {
			if seg == "" || seg == "." || seg == ".." || types.FileType(cur.Type) != types.FileTypeFolder {
				return notFound
			}
			child, err := fileClient.GetChildFile(ctx, cur, owner.ID, seg, true)
			if err != nil {
				return notFound
			}
			child.Edges.Owner = owner
			cur = child
		}
	}

	if types.FileType(cur.Type) == types.FileTypeFolder {
		if !strings.HasSuffix(c.Request.URL.Path, "/") {
			c.Redirect(http.StatusMovedPermanently, c.Request.URL.EscapedPath()+"/")
			return nil
		}

		children, err := fileClient.GetChildFiles(ctx, &inventory.ListFileParameters{
			PaginationArgs: &inventory.PaginationArgs{
				PageSize: 1000,
				OrderBy:  "name",
				Order:    inventory.OrderDirectionAsc,
			},
		}, owner.ID, cur)
		if err != nil {
			return serializer.NewError(serializer.CodeDBError, "failed to list folder", err)
		}

		title := folder.Name
		if subPath != "" {
			title += "/" + subPath
		}
		var b strings.Builder
		b.WriteString("<!DOCTYPE html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">")
		b.WriteString("<title>" + html.EscapeString(title) + "</title>")
		b.WriteString("<style>body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif;max-width:900px;margin:32px auto;padding:0 16px;color:#222}h1{font-size:20px;word-break:break-all}table{width:100%;border-collapse:collapse}td{padding:8px 4px;border-bottom:1px solid #eee;font-size:14px}td.s{color:#888;text-align:right;white-space:nowrap}a{color:#0666eb;text-decoration:none;word-break:break-all}a:hover{text-decoration:underline}</style></head><body>")
		b.WriteString("<h1>" + html.EscapeString(title) + "</h1><table>")
		if subPath != "" {
			b.WriteString("<tr><td><a href=\"../\">../</a></td><td class=\"s\"></td></tr>")
		}
		for _, f := range children.Files {
			href := url.PathEscape(f.Name)
			label := html.EscapeString(f.Name)
			size := ""
			if types.FileType(f.Type) == types.FileTypeFolder {
				href += "/"
				label += "/"
			} else {
				size = soraHumanSize(f.Size)
			}
			b.WriteString(fmt.Sprintf("<tr><td><a href=\"%s\">%s</a></td><td class=\"s\">%s</td></tr>", html.EscapeString(href), label, size))
		}
		b.WriteString("</table></body></html>")
		c.Header("Cache-Control", "no-cache")
		c.Data(http.StatusOK, "text/html; charset=utf-8", []byte(b.String()))
		return nil
	}

	subLink := *dl
	subLink.Name = cur.Name
	subLink.Edges.File = cur

	m := manager.NewFileManager(dep, owner)
	defer m.Recycle()

	expire := time.Now().Add(settings.EntityUrlValidDuration(c))
	res, earliestExpire, err := m.GetUrlForRedirectedDirectLink(c, &subLink,
		fs.WithUrlExpire(&expire),
		fs.WithIsDownload(download),
	)
	if err != nil {
		return err
	}

	c.Redirect(http.StatusFound, res)
	if earliestExpire != nil {
		c.Header("Cache-Control", fmt.Sprintf("public, max-age=%d", int(time.Until(*earliestExpire).Seconds())))
	}
	return nil
}

func soraHumanSize(b int64) string {
	units := []string{"B", "KB", "MB", "GB", "TB", "PB"}
	v := float64(b)
	i := 0
	for v >= 1024 && i < len(units)-1 {
		v /= 1024
		i++
	}
	if i == 0 {
		return fmt.Sprintf("%d B", b)
	}
	return fmt.Sprintf("%.2f %s", v, units[i])
}
