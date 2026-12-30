// 空盒 Sora: uploads into a load balance policy. The server picks a child policy when creating the
// upload session; we then delegate to the uploader of that child policy.
import Base from "./base";

export default class LoadBalance extends Base {
  public async upload() {
    const child = this.task.session?.storage_policy;
    if (!child) {
      throw new Error("Upload session did not return a storage policy");
    }
    this.task.policy = child;
    const d: any = this.manager.dispatchUploader(this.task);
    const self: any = this;
    d.subscriber = self.subscriber;
    d.cancelToken = self.cancelToken;
    d.status = this.status;
    d.progress = this.progress;
    Object.defineProperty(this, "progress", {
      get: () => d.progress,
      set: (v) => {
        d.progress = v;
      },
      configurable: true,
    });
    this.logger.info("Load balance policy resolved to child policy:", child);
    await d.upload();
    await d.afterUpload();
  }
}
