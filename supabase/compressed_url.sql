-- 图片压缩方案：给 wallpapers 表加一列存"给浏览/下载用的压缩版"链接。
-- 压缩版跟原图存在同一个 wallpapers 这个 Storage 桶里，只是文件名不同
-- （不新建桶，省一套权限配置）。
-- 老内容（这一列跑之前发布的）这一列会是 null，App 端要自动退回读原图。
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

alter table wallpapers add column if not exists compressed_url text;
