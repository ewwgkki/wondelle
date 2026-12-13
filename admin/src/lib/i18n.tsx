import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

// 后台界面本身的文字（导航、按钮、提示语、表单 label）才走这套翻译——跟
// mobile/src/lib/i18n.tsx 是同一套模式（Context + 字典 + useLanguage()
// hook），只是存储换成 localStorage（这是网页，不是 App，没有 AsyncStorage）。
// 壁纸内容本身的中英文（title_cn/title_en/story_cn/story_en）跟这个是两件
// 事，永远是分开的表单字段，不受这里的语言切换影响。
export type Language = "zh" | "en";

const STORAGE_KEY = "wondelle-admin-language";

const translations = {
  zh: {
    appTitle: "Little Wonder 内容后台",
    navUpload: "上传新内容",
    navGallery: "内容管理",
    navMarks: "印记工具",
    navStats: "下载排行榜",
    navMessages: "留言",
    navSettings: "压缩设置",
    navUsers: "用户",
    navLogout: "退出登录",

    loginSubtitle: "登录后可以上传新的一天壁纸+故事",
    emailLabel: "邮箱",
    passwordLabel: "密码",
    loginFailedPrefix: "登录失败：",
    loginButton: "登录",

    loadingText: "加载中…",
    loadFailedPrefix: "加载失败：",
    uncategorized: "未分类",
    editButton: "编辑",
    deleteButton: "删除",
    deletingButton: "删除中…",

    gallerySubtitle: "查看和编辑已发布的内容",
    searchPlaceholder: "按日期、标题或主题搜索…",
    exportButton: "导出备份",
    exportingButton: "导出中…",
    exportSuccess: (count: number) => `已导出 ${count} 条记录。`,
    exportFailedPrefix: "导出失败：",
    contentRunway: (lastDate: string, daysLeft: number) =>
      `内容排到 ${lastDate}，还剩 ${daysLeft} 天${daysLeft < 14 ? "，该备稿了" : ""}`,
    searchResultCount: (filtered: number, total: number, note: string) =>
      `找到 ${filtered} / ${total} 天的内容（搜索时不能拖动排序）${note}`,
    totalCount: (total: number, note: string) =>
      `共 ${total} 天的内容，拖动最左边的把手可以调整发布顺序，一组图会整组一起移动（已发布的锁住了，不能拖）${note}`,
    categoriesErrorNote: "（分类信息加载失败）",
    noResults: "没有匹配的结果。",
    lockedBadge: "已发布，不能拖动排序",
    seriesCountBadge: (count: number) => `${count} 张`,
    deleteSeriesConfirm: (title: string, date: string, count: number) =>
      `确定要删除「${title}」（${date}）这一整组 ${count} 张吗？这个操作不能撤销。只想删其中一张的话，点“编辑”进去单独去掉。`,
    dateTakenError: "这一天已经有内容了。一天只能发一组；想往那组里加图，去「内容管理」点那一天的“编辑”。",
    uploadImagesHint: "可以一次选多张，同一组的图一起传；也可以分几次选，会接在后面。",
    imagesImportedToast: (count: number) => `已导入 ${count} 张图片`,
    publishSeriesButton: (count: number) => `发布这一组（${count} 张）`,
    seriesFirstLabel: "第 1 张 · 今日页默认",
    seriesNthLabel: (n: number) => `第 ${n} 张`,
    seriesNewTag: "新加",
    seriesReplacedTag: "已替换",
    seriesMoveEarlier: "往前移",
    seriesMoveLater: "往后移",
    seriesRemove: "去掉这张",
    seriesReplace: "替换",
    seriesImagesLabel: "这一组的图片",
    seriesEditHint: "← → 调整顺序，✕ 去掉，“替换”换成另一个文件。标题和故事整组共用，改了会一起更新。",
    seriesAddImagesLabel: "往这一组里加图",
    seriesEmptyError: "这一组至少要留一张图。想删掉整组，回到列表点“删除”。",
    deleteConfirm: (title: string, date: string) => `确定要删除「${title}」（${date}）吗？这个操作不能撤销。`,

    editSubtitle: "编辑内容",
    notFound: "没找到这条内容",
    backToList: "← 返回列表",
    dateLabel: "日期",
    themeLabel: "主题 Theme",
    categoryLabel: "分类 Category",
    categoryErrorOption: "读取分类失败",
    categoryPlaceholder: "请选择",
    titleCnLabel: "中文标题",
    titleEnLabel: "英文标题",
    storyCnLabel: "中文故事",
    storyEnLabel: "英文故事",
    tagsLabel: "标签（用逗号分开，例如 childhood, summer, nostalgia）",
    saveButton: "保存修改",
    saveSuccess: "已保存修改",
    saveFailedPrefix: "保存失败：",
    pickDateError: "请选日期",
    pickCategoryError: "请选分类",
    checklistRequiredError: "请先勾选完发布前检查清单",
    imageUploadFailedPrefix: "图片上传失败: ",
    compressedUploadFailedPrefix: "压缩版上传失败: ",
    previewUploadFailedPrefix: "预览版上传失败: ",

    uploadSubtitle: "上传一天的壁纸 + 故事",
    themePlaceholder: "例如 Childhood",
    uploadImageLabel: '壁纸图片（已经合成好签名的成品图——没合成的话先去"印记工具"页导出一张）',
    publishButton: "发布这一天",
    publishSuccess: (date: string) => `发布成功：${date}`,
    publishFailedPrefix: "发布失败：",
    pickImageError: "请选择一张图片",
    contentSaveFailedPrefix: "内容保存失败: ",

    settingsSubtitle: "浏览 / 免费下载的压缩清晰度",
    settingsExplanation:
      "这两个值是 JPEG 压缩质量（1–100，越大越清楚、文件也越大）。只影响以后新上传或替换的图片——已经发布的内容要吃到新数值，得让 Kai 在终端跑一遍 scripts/backfill-compressed.mjs --all --yes 和 scripts/backfill-preview.mjs --all --yes。",
    previewQualityLabel: "浏览清晰度（App 里刷图看到的，preview_url）",
    displayQualityLabel: '免费下载清晰度（没解锁原图的用户"保存到相册"，compressed_url）',
    qualityWarning:
      "注意：浏览清晰度比免费下载清晰度还低了——设计上浏览应该比免费下载清楚一点，不是必须，但这样设大概率不是你想要的，确认一下。",
    saveWord: "保存",
    savingWord: "保存中…",
    settingsSaveSuccess:
      "已保存。新上传/替换的图片会用这两个值——已经发布的老内容不受影响，想让老内容也用新清晰度得重新跑一遍 scripts/backfill-*.mjs --all。",
    settingsDefaultsNote: (preview: number, display: number) =>
      `默认值（表读不到时的兜底）：浏览 ${preview}、免费下载 ${display}。付费解锁的原图不受这两个值影响，永远是原始上传的图。`,

    statsSubtitle: "每张壁纸的浏览量和保存次数",
    statsNone: "还没有发布任何壁纸。",
    statsSummary: (views: number, downloads: number, favorites: number, count: number) =>
      `一共 ${views} 次浏览、${downloads} 次保存、${favorites} 次收藏，${count} 张壁纸`,
    statsEngagement: (likes: number, shares: number) => `点赞 ${likes} 次 · 分享 ${shares} 次`,
    statsRegisteredUsers: (count: number) => ` · ${count} 个注册用户`,
    statsRetention: (active: number, d7: number, d30: number) =>
      `${active} 个用户有过收藏/下载互动，其中 ${d7} 个跨度超过 7 天、${d30} 个超过 30 天（不是只打开过一次就走了）`,
    statsColRank: "#",
    statsColDate: "日期",
    statsColTitle: "标题",
    statsColViews: "浏览次数",
    statsColDownloads: "保存次数",
    statsColFavorites: "收藏次数",
    statsColLikes: "点赞",
    statsColShares: "分享",

    usersSubtitle: "注册用户和付费用户名单",
    usersRegisteredHeading: "注册用户",
    usersPaidHeading: "付费用户",
    usersColId: "用户 ID",
    usersColEmail: "邮箱",
    usersColSignupDate: "注册时间",
    usersColCredits: "额度包",
    usersColFullUnlock: "全部解锁",
    usersColAccountType: "账号类型",
    usersNoneRegistered: "还没有注册用户。",
    usersNonePaid: "还没有付费用户。",
    usersCreditsStatus: (used: number, total: number) => `已用 ${used}/${total}`,
    usersFullUnlockSince: (date: string) => `✓ 自 ${date}`,
    usersDash: "—",
    usersTesterLabel: "测试账号",
    usersPaidLabel: "付费用户",
    testersHeading: "VIP / 内部测试名单",
    testersIntro:
      "名单里的邮箱会解锁全部壁纸原图并去广告。邮箱已有账号的立即生效；还没注册的，等对方用这个邮箱注册时自动生效。",
    testersEmailPlaceholder: "用户邮箱",
    testersNotePlaceholder: "备注（选填，比如 VIP / 测试）",
    testersAddButton: "加入名单",
    testersAdding: "添加中…",
    testersAddedActive: (email: string) => `已加入 ${email}——这个邮箱已有账号，权益已生效。`,
    testersAddedPending: (email: string) => `已加入 ${email}——这个邮箱还没注册，注册后会自动解锁。`,
    testersRemoved: (email: string) => `已移除 ${email}。`,
    testersActionFailedPrefix: "操作失败：",
    testersNone: "名单还是空的。",
    testersColNote: "备注",
    testersColAddedAt: "加入时间",
    testersColStatus: "状态",
    testersStatusActive: "已注册 · 已解锁",
    testersStatusPending: "等待注册",
    testersRemoveButton: "移除",
    testersRemoveConfirm: (email: string) =>
      `确定把 ${email} 移出名单吗？如果这个账号没有真实购买过"全部解锁"，它的解锁和去广告会一并收回。`,

    messagesSubtitle: "用户从 App 里发来的留言",
    messagesNone: "还没有收到任何留言。",
    messageDeleteConfirm: "确定删除这条留言吗？处理完的留言删掉就行，删除后不能恢复。",

    marksSubtitle: '给壁纸加签名/印章，导出成品图再去上传页选用',
    meEmptyHint: "先在右边选一张壁纸图片开始 ↗",
    meTitle: "印记调整工具",
    meSubHint: "签名和印章可以同时开启，各自独立调位置/角度/颜色",
    meStep1Label: "1. 选择壁纸图片",
    meSignatureTitle: "签名 (Signature)",
    meStampTitle: "印章 (Stamp)",
    meStyleLabel: "款式",
    meColorLabel: "颜色",
    meResetColorButton: "恢复原色",
    meRotationLabel: "角度",
    meWeightLabel: "字体粗细",
    meSizeLabel: "大小（占图片宽度）",
    meOpacityLabel: "透明度",
    meShadowLabel: "投影",
    meShadowEnableLabel: "启用自动投影",
    meShadowDarkLabel: "投影用深色",
    mePositionHint: "位置：直接在左边图上拖动对应的印记。拖之前先点一下选中它，也可以用键盘方向键微调选中的那个。",
    meScaleHint:
      "缩放：鼠标压在签名/印章上滚轮调它的大小；压在壁纸空白处滚轮缩放预览（不影响导出分辨率），双击可恢复默认缩放。",
    meFilenameLabel: "导出文件名",
    meSaveHintNoPicker: "当前浏览器不支持另存为对话框，导出会直接存到浏览器默认下载文件夹（换 Chrome/Edge 可以自己选文件夹）。",
    meExportButton: "导出成品图片",
    meResetAllButton: "重置全部",
    meExportToast: "图片已经导出成功了",

    checklistLegend: "发布前检查清单",
    checklistNoTextBurnedIn: "图片里没有烧进文字（标题/故事文字），只有说好的品牌签名/印章",
    checklistNoAiArtifacts: "没有明显的 AI 瑕疵（手/脸/肢体错误等）",
    checklistPortraitRatio: "竖版比例正确（9:19.5 左右），没有黑边",
    checklistTopSpace: "顶部留了状态栏呼吸空间，没有把主体顶到最上沿",
    checklistSignatureComposited: "Elsie & Mi 签名/印章已经合成好",
    checklistModerationPassed: "已经看过一遍：没有 NSFW / 暴力 / 政治 / 商标冲突内容",

    presetSigWhite: "白色",
    presetSigDark: "深色",
    presetSigSage: "素雅绿",
    presetSigPixel: "像素码",
    presetSigCat: "猫爪",
    presetSigGold: "金色",
    presetSigHeart: "爱心",
    presetSigBlush: "粉彩",
    presetStampCircle: "圆形",
    presetStampOval: "椭圆",
    pngFileTypeDescription: "PNG 图片",
  },
  en: {
    appTitle: "Wondelle Admin",
    navUpload: "Upload New",
    navGallery: "Manage Content",
    navMarks: "Mark Tool",
    navStats: "Download Rankings",
    navMessages: "Messages",
    navSettings: "Compression Settings",
    navUsers: "Users",
    navLogout: "Log Out",

    loginSubtitle: "Log in to upload today's wallpaper + story",
    emailLabel: "Email",
    passwordLabel: "Password",
    loginFailedPrefix: "Login failed: ",
    loginButton: "Log In",

    loadingText: "Loading…",
    loadFailedPrefix: "Failed to load: ",
    uncategorized: "Uncategorized",
    editButton: "Edit",
    deleteButton: "Delete",
    deletingButton: "Deleting…",

    gallerySubtitle: "View and edit published content",
    searchPlaceholder: "Search by date, title, or theme…",
    exportButton: "Export Backup",
    exportingButton: "Exporting…",
    exportSuccess: (count: number) => `Exported ${count} records.`,
    exportFailedPrefix: "Export failed: ",
    contentRunway: (lastDate: string, daysLeft: number) =>
      `Content scheduled through ${lastDate}, ${daysLeft} day${daysLeft === 1 ? "" : "s"} left${daysLeft < 14 ? " — time to prep more" : ""}`,
    searchResultCount: (filtered: number, total: number, note: string) =>
      `Found ${filtered} / ${total} days (reordering disabled while searching)${note}`,
    totalCount: (total: number, note: string) =>
      `${total} days total — drag the leftmost handle to reorder; a set of images moves together (published ones are locked)${note}`,
    categoriesErrorNote: " (failed to load categories)",
    noResults: "No matching results.",
    lockedBadge: "Published — locked",
    seriesCountBadge: (count: number) => `${count} images`,
    deleteSeriesConfirm: (title: string, date: string, count: number) =>
      `Delete "${title}" (${date}) — all ${count} images? This can't be undone. To remove just one image, open Edit instead.`,
    dateTakenError: "This date already has content. Each day holds one set; to add images to it, open that day's Edit in Manage.",
    uploadImagesHint: "Pick several images at once for one set, or pick in batches — new picks are added at the end.",
    imagesImportedToast: (count: number) => `Imported ${count} image${count === 1 ? "" : "s"}`,
    publishSeriesButton: (count: number) => `Publish this set (${count} images)`,
    seriesFirstLabel: "#1 · shown first on Today",
    seriesNthLabel: (n: number) => `#${n}`,
    seriesNewTag: "new",
    seriesReplacedTag: "replaced",
    seriesMoveEarlier: "Move earlier",
    seriesMoveLater: "Move later",
    seriesRemove: "Remove this image",
    seriesReplace: "Replace",
    seriesImagesLabel: "Images in this set",
    seriesEditHint: "← → to reorder, ✕ to remove, Replace to swap in another file. Title and story are shared by the whole set.",
    seriesAddImagesLabel: "Add images to this set",
    seriesEmptyError: "Keep at least one image. To delete the whole set, use Delete in the list.",
    deleteConfirm: (title: string, date: string) =>
      `Delete "${title}" (${date})? This cannot be undone.`,

    editSubtitle: "Edit Content",
    notFound: "Content not found",
    backToList: "← Back to List",
    dateLabel: "Date",
    themeLabel: "Theme",
    categoryLabel: "Category",
    categoryErrorOption: "Failed to load categories",
    categoryPlaceholder: "Please select",
    titleCnLabel: "Chinese Title",
    titleEnLabel: "English Title",
    storyCnLabel: "Chinese Story",
    storyEnLabel: "English Story",
    tagsLabel: "Tags (comma-separated, e.g. childhood, summer, nostalgia)",
    saveButton: "Save Changes",
    saveSuccess: "Changes saved",
    saveFailedPrefix: "Save failed: ",
    pickDateError: "Please pick a date",
    pickCategoryError: "Please pick a category",
    checklistRequiredError: "Please complete the pre-publish checklist first",
    imageUploadFailedPrefix: "Image upload failed: ",
    compressedUploadFailedPrefix: "Compressed version upload failed: ",
    previewUploadFailedPrefix: "Preview version upload failed: ",

    uploadSubtitle: "Upload a day's wallpaper + story",
    themePlaceholder: "e.g. Childhood",
    uploadImageLabel: 'Wallpaper image (final, mark already composited — if not, export one from the "Mark Tool" page first)',
    publishButton: "Publish This Day",
    publishSuccess: (date: string) => `Published: ${date}`,
    publishFailedPrefix: "Publish failed: ",
    pickImageError: "Please select an image",
    contentSaveFailedPrefix: "Failed to save content: ",

    settingsSubtitle: "Browsing / free-download compression quality",
    settingsExplanation:
      "These two values are JPEG quality (1–100, higher = sharper and bigger files). They only affect images uploaded or replaced from now on — for already-published content to pick up a new value, Kai needs to run scripts/backfill-compressed.mjs --all --yes and scripts/backfill-preview.mjs --all --yes from the terminal.",
    previewQualityLabel: "Browsing quality (shown while scrolling in the app, preview_url)",
    displayQualityLabel: 'Free-download quality (for "save to photos" before unlocking, compressed_url)',
    qualityWarning:
      "Note: browsing quality is lower than free-download quality — by design browsing should be a bit sharper than free download. Not required, but this is probably not what you want — double-check it.",
    saveWord: "Save",
    savingWord: "Saving…",
    settingsSaveSuccess:
      "Saved. Newly uploaded/replaced images will use these two values — already-published content is unaffected; to apply the new quality to old content too, rerun scripts/backfill-*.mjs --all.",
    settingsDefaultsNote: (preview: number, display: number) =>
      `Defaults (used when the table can't be read): browsing ${preview}, free download ${display}. Paid-unlocked originals are never affected by these — always the raw uploaded image.`,

    statsSubtitle: "Views and saves per wallpaper",
    statsNone: "No wallpapers published yet.",
    statsSummary: (views: number, downloads: number, favorites: number, count: number) =>
      `${views} views, ${downloads} saves, ${favorites} favorites total across ${count} wallpapers`,
    statsEngagement: (likes: number, shares: number) => `${likes} likes · ${shares} shares`,
    statsRegisteredUsers: (count: number) => ` · ${count} registered users`,
    statsRetention: (active: number, d7: number, d30: number) =>
      `${active} users have favorited/downloaded at least once, ${d7} of them spanning over 7 days, ${d30} over 30 days (not just a single visit)`,
    statsColRank: "#",
    statsColDate: "Date",
    statsColTitle: "Title",
    statsColViews: "Views",
    statsColDownloads: "Saves",
    statsColFavorites: "Favorites",
    statsColLikes: "Likes",
    statsColShares: "Shares",

    usersSubtitle: "Registered and paying users",
    usersRegisteredHeading: "Registered Users",
    usersPaidHeading: "Paying Users",
    usersColId: "User ID",
    usersColEmail: "Email",
    usersColSignupDate: "Signed up",
    usersColCredits: "Credit Pack",
    usersColFullUnlock: "Full Unlock",
    usersColAccountType: "Account Type",
    usersNoneRegistered: "No registered users yet.",
    usersNonePaid: "No paying users yet.",
    usersCreditsStatus: (used: number, total: number) => `Used ${used}/${total}`,
    usersFullUnlockSince: (date: string) => `✓ since ${date}`,
    usersDash: "—",
    usersTesterLabel: "Test Account",
    usersPaidLabel: "Paying Customer",
    testersHeading: "VIP / Internal Testers",
    testersIntro:
      "Emails on this list get every original wallpaper unlocked and no ads. Existing accounts are upgraded immediately; unregistered emails are upgraded automatically when they sign up.",
    testersEmailPlaceholder: "User email",
    testersNotePlaceholder: "Note (optional, e.g. VIP / tester)",
    testersAddButton: "Add to list",
    testersAdding: "Adding…",
    testersAddedActive: (email: string) => `Added ${email} — account exists, access is active now.`,
    testersAddedPending: (email: string) => `Added ${email} — not registered yet, access unlocks on signup.`,
    testersRemoved: (email: string) => `Removed ${email}.`,
    testersActionFailedPrefix: "Action failed: ",
    testersNone: "The list is empty.",
    testersColNote: "Note",
    testersColAddedAt: "Added",
    testersColStatus: "Status",
    testersStatusActive: "Registered · Unlocked",
    testersStatusPending: "Awaiting signup",
    testersRemoveButton: "Remove",
    testersRemoveConfirm: (email: string) =>
      `Remove ${email} from the list? Unless this account really purchased the full unlock, its unlock and ad-free access will be revoked.`,

    messagesSubtitle: "Messages sent from the app",
    messagesNone: "No messages yet.",
    messageDeleteConfirm: "Delete this message? Once handled, it's fine to delete — this cannot be undone.",

    marksSubtitle: 'Add a signature/stamp to a wallpaper, then export and pick it on the Upload page',
    meEmptyHint: "Pick a wallpaper image on the right to start ↗",
    meTitle: "Mark Editor",
    meSubHint: "Signature and stamp can be on at the same time — each has its own position/angle/color",
    meStep1Label: "1. Choose a wallpaper image",
    meSignatureTitle: "Signature",
    meStampTitle: "Stamp",
    meStyleLabel: "Style",
    meColorLabel: "Color",
    meResetColorButton: "Reset Color",
    meRotationLabel: "Rotation",
    meWeightLabel: "Stroke Weight",
    meSizeLabel: "Size (% of image width)",
    meOpacityLabel: "Opacity",
    meShadowLabel: "Shadow",
    meShadowEnableLabel: "Enable auto shadow",
    meShadowDarkLabel: "Use dark shadow",
    mePositionHint: "Position: drag the mark directly on the image at left. Click to select it first, or nudge the selected mark with arrow keys.",
    meScaleHint:
      "Zoom: scroll with the cursor over the signature/stamp to resize it; scroll over empty space to zoom the preview (doesn't affect export resolution); double-click to reset the zoom.",
    meFilenameLabel: "Export filename",
    meSaveHintNoPicker: "This browser doesn't support a Save As dialog — export will go straight to your browser's default downloads folder (switch to Chrome/Edge to pick a folder).",
    meExportButton: "Export Final Image",
    meResetAllButton: "Reset All",
    meExportToast: "Image exported successfully",

    checklistLegend: "Pre-publish checklist",
    checklistNoTextBurnedIn: "No text (title/story) burned into the image — only the agreed brand signature/stamp",
    checklistNoAiArtifacts: "No obvious AI artifacts (hands/faces/limbs, etc.)",
    checklistPortraitRatio: "Correct portrait ratio (~9:19.5), no black bars",
    checklistTopSpace: "Status-bar breathing room left at the top, subject isn't pushed to the very edge",
    checklistSignatureComposited: "Elsie & Mi signature/stamp is already composited in",
    checklistModerationPassed: "Already reviewed once: no NSFW / violence / political / trademark-conflict content",

    presetSigWhite: "White",
    presetSigDark: "Dark",
    presetSigSage: "Sage",
    presetSigPixel: "Pixel",
    presetSigCat: "Cat Paw",
    presetSigGold: "Gold",
    presetSigHeart: "Heart",
    presetSigBlush: "Blush",
    presetStampCircle: "Circle",
    presetStampOval: "Oval",
    pngFileTypeDescription: "PNG Image",
  },
} as const;

export type TranslationKey = keyof typeof translations.en;
type FunctionKeys = {
  [K in TranslationKey]: (typeof translations.en)[K] extends (...args: never[]) => string ? K : never;
}[TranslationKey];
export type PlainTranslationKey = Exclude<TranslationKey, FunctionKeys>;
type PlainKeys = PlainTranslationKey;

type LanguageContextValue = {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: PlainKeys) => string;
  tf: <K extends FunctionKeys>(key: K, ...args: Parameters<(typeof translations.en)[K]>) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadStoredLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "zh") return stored;
  } catch {
    // localStorage 不可用（极少数隐私模式场景）就退回默认中文
  }
  return "zh";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(loadStoredLanguage);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 存不了就只在这次会话里生效，不影响当前使用
    }
  }, []);

  const t = useCallback((key: PlainKeys) => translations[language][key] as string, [language]);
  const tf = useCallback(
    <K extends FunctionKeys>(key: K, ...args: Parameters<(typeof translations.en)[K]>) => {
      const fn = translations[language][key] as (...a: typeof args) => string;
      return fn(...args);
    },
    [language],
  );

  const value = useMemo(() => ({ language, setLanguage, t, tf }), [language, setLanguage, t, tf]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within a LanguageProvider");
  return ctx;
}
