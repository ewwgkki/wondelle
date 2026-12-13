-- 给 wallpapers 表加一列 preview_url：专门给"浏览"用的、比 compressed_url
-- 清晰一点的压缩版（485px 宽 / 40% JPEG 质量，compressed_url 是 485px / 32%）。
-- 免费用户"保存到相册"继续走 compressed_url 不变——这两个字段故意分开，
-- 不然浏览变清楚了会顺带让免费下载也变清楚，削弱付费解锁原图的价值。
-- 详见 mobile/src/lib/supabase.ts 的 displayImageUrl() / freeDownloadImageUrl()。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

alter table wallpapers add column if not exists preview_url text;
