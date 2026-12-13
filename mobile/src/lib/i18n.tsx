import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

// This translates the app's own menu/navigation chrome (tab labels,
// headings, the Settings/About screens). Wallpaper content display (which
// of title_cn/title_en/story_cn/story_en to show, and whether to show one
// language or both) is governed by the display*/secondary* helpers below —
// see their own comments for the exact rule.
export type Language = 'en' | 'zh';
type LanguagePreference = Language | 'system';

const STORAGE_KEY = 'wondelle-language-preference';

const translations = {
  en: {
    today: 'Today',
    archive: 'Journal',
    favorites: 'Collections',
    // Archive card badge for a day with a set of images; {count} is replaced.
    setCountBadge: '{count} images',
    actionLike: 'Like',
    actionFavorite: 'Save',
    actionDownload: 'Download',
    actionShare: 'Share',
    menu: 'Menu',
    welcomeBack: 'Welcome back',
    account: 'Account',
    settings: 'Settings',
    about: 'About',
    back: '‹ Back',
    language: 'Language',
    languageSystem: 'System default',
    languageEnglish: 'English',
    languageChinese: '中文',
    version: 'Version',
    checkForUpdate: 'Check for update',
    checkingForUpdate: 'Checking…',
    upToDate: "You're on the latest version.",
    updateAvailable: 'A new version is available',
    download: 'Download',
    checkFailed: "Couldn't check for updates",
    permissionNeededTitle: 'Permission needed',
    permissionNeededAskAgain: 'Please allow Wondelle to access your photos to save wallpapers.',
    permissionNeededSettings:
      'Photo access is turned off for Wondelle. Enable it in your phone Settings > Apps > Wondelle > Permissions.',
    shareTextCopied: 'Text copied — paste it in if the app only sends the picture',
    shareFailedTitle: "Couldn't share",
    shareFailedMessage: 'Something went wrong while sharing: ',
    downloadFailedTitle: 'Download failed',
    downloadFailedMessage: "Couldn't download the image: ",
    saveFailedTitle: 'Save failed',
    saveFailedMessage: "Couldn't save to your photos: ",
    savedTitle: 'Saved',
    savedMessage: 'The wallpaper has been saved to your photos.',
    somethingWrongTitle: 'Something went wrong',
    unlockConfirmTitle: 'Unlock this wallpaper?',
    unlockConfirmMessage: (remaining: number) => `You'll have ${remaining} unlock credit${remaining === 1 ? '' : 's'} left after this.`,
    unlockConfirmButton: 'Unlock & Download',
    unlockCancelButton: 'Cancel',
    outOfCreditsMessage: "You're out of unlock credits. Unlocking gets you the original high-quality wallpapers and removes ads too — or keep going with the compressed version.",
    getOriginalPrompt: 'Want the original high-quality wallpapers? ',
    getOriginalLink: 'Unlock originals',
    downloadCompressedButton: 'Download anyway',
    unlockStatusUsed: (used: number, total: number) => `Original unlocks: ${used}/${total} used`,
    unlockStatusAll: 'All wallpapers unlocked in original quality',
    unlockStatusNone: "You haven't unlocked any original downloads yet.",
    unlockScreenTitle: 'Unlock Originals',
    unlock30Title: '30 Wallpapers',
    unlock30Description: 'Unlock original-quality downloads for 30 wallpapers of your choice, and remove ads.',
    unlockAllTitle: 'All Wallpapers, Forever',
    unlockAllDescription: 'Unlock original-quality downloads for every wallpaper — past, present, and future — and remove ads.',
    upgradeToAllTitle: 'Upgrade to All',
    upgradeToAllDescription: 'You already own 30 — upgrade to unlock everything for just the difference.',
    restorePurchases: 'Restore purchases',
    purchaseFailedTitle: 'Purchase failed',
    verifyRetryButton: 'Retry verification',
    verifyFailedTitle: "Couldn't confirm purchase",
    verifyFailedMessage:
      "We couldn't confirm your purchase just yet. If you were charged, your money is safe — tap Retry, or reopen Unlock Originals later and tap Restore purchases. If it keeps failing, contact us from the About page.",
    verifyingPurchase: 'Confirming your purchase…',
    signInRequiredTitle: 'Sign in required',
    signInRequiredMessage: 'Create a free account to make a purchase — your unlocks will be tied to it.',
    contactTitle: 'Contact Wondelle',
    contactPlaceholder: 'Tell us what you think, or report a problem…',
    contactSubmitButton: 'Send',
    contactSuccessMessage: "Thanks — we've got your message.",
    contactFailedMessage: "Couldn't send your message: ",
    loadingText: 'Loading…',
    accountNotSignedIn: "You're not signed in on this device yet.",
    accountRegisterButton: 'Register',
    accountLoginButton: 'Log in',
    accountLoggingOut: 'Logging out…',
    accountLogoutButton: 'Log out',
    logoutFailedTitle: 'Logout failed',
    accountDeleteButton: 'Delete account',
    accountDeleting: 'Deleting…',
    deleteAccountConfirmTitle: 'Delete your account?',
    deleteAccountConfirmMessage:
      'This permanently deletes your account and everything tied to it: favorites, download history, and any purchased unlocks. It cannot be undone, and purchases made through Google Play are not refunded.',
    deleteAccountConfirmAction: 'Delete',
    deleteAccountDoneTitle: 'Account deleted',
    deleteAccountDoneMessage: 'Your account and its data have been deleted.',
    deleteAccountFailedTitle: 'Could not delete account',
    loginScreenTitle: 'Log in',
    emailPlaceholder: 'Email',
    passwordPlaceholder: 'Password',
    forgotPasswordLink: 'Forgot password?',
    loggingIn: 'Logging in…',
    loginButton: 'Log in',
    loginFailedTitle: 'Login failed',
    registerScreenTitle: 'Register',
    confirmPasswordPlaceholder: 'Confirm password',
    passwordMismatch: "Passwords don't match.",
    passwordTooShort: 'Password must be at least 6 characters.',
    creatingAccount: 'Creating account…',
    createAccountButton: 'Create account',
    registrationNeedsConfirmationTitle: 'Registration needs confirmation',
    registrationNeedsConfirmationMessage: 'Check your email to confirm your account before you can use it.',
    registrationFailedTitle: 'Registration failed',
    resetPasswordScreenTitle: 'Reset password',
    resetLinkSentMessage: 'Check your email for a link to reset your password.',
    sendingResetLink: 'Sending…',
    sendResetLinkButton: 'Send reset link',
    setNewPasswordScreenTitle: 'Set a new password',
    newPasswordPlaceholder: 'New password',
    confirmNewPasswordPlaceholder: 'Confirm new password',
    savingNewPassword: 'Saving…',
    saveNewPasswordButton: 'Save new password',
    resetLinkInvalidError: 'This reset link is invalid or expired. Request a new one.',
    passwordUpdatedTitle: 'Password updated',
    passwordUpdatedMessage: 'You can now log in with your new password.',
    resetPasswordFailedTitle: "Couldn't reset password",
  },
  zh: {
    today: '今日',
    archive: '往日',
    favorites: '拾藏',
    setCountBadge: '{count} 张',
    actionLike: '点赞',
    actionFavorite: '收藏',
    actionDownload: '下载',
    actionShare: '分享',
    menu: '菜单',
    welcomeBack: '欢迎回来',
    account: '账号',
    settings: '设置',
    about: '关于',
    back: '‹ 返回',
    language: '语言',
    languageSystem: '跟随系统',
    languageEnglish: 'English',
    languageChinese: '中文',
    version: '版本',
    checkForUpdate: '检查更新',
    checkingForUpdate: '检查中…',
    upToDate: '已经是最新版本。',
    updateAvailable: '有新版本可用',
    download: '下载',
    checkFailed: '检查更新失败',
    permissionNeededTitle: '需要权限',
    permissionNeededAskAgain: '请允许 Wondelle 访问你的照片，才能保存壁纸。',
    permissionNeededSettings: 'Wondelle 的照片访问权限已关闭。请到手机的"设置 > 应用 > Wondelle > 权限"里开启。',
    shareTextCopied: '文字已复制，可以粘贴给朋友',
    shareFailedTitle: '分享失败',
    shareFailedMessage: '分享时出了点问题：',
    downloadFailedTitle: '下载失败',
    downloadFailedMessage: '图片下载失败：',
    saveFailedTitle: '保存失败',
    saveFailedMessage: '保存到相册失败：',
    savedTitle: '已保存',
    savedMessage: '壁纸已保存到你的相册。',
    somethingWrongTitle: '出错了',
    unlockConfirmTitle: '解锁这张原图？',
    unlockConfirmMessage: (remaining: number) => `解锁后还剩 ${remaining} 张额度。`,
    unlockConfirmButton: '解锁并下载',
    unlockCancelButton: '取消',
    outOfCreditsMessage: '原图额度已用完——解锁后可以下载高清原图，还能去掉广告，或者继续下载压缩版。',
    getOriginalPrompt: '想要高清原图？',
    getOriginalLink: '去解锁',
    downloadCompressedButton: '继续下载压缩版',
    unlockStatusUsed: (used: number, total: number) => `原图解锁：已用 ${used}/${total}`,
    unlockStatusAll: '已解锁全部壁纸原图',
    unlockStatusNone: '还没有解锁过任何原图下载。',
    unlockScreenTitle: '解锁原图',
    unlock30Title: '30 张壁纸',
    unlock30Description: '解锁 30 张你自己选的壁纸原图下载，同时去除广告。',
    unlockAllTitle: '永久解锁全部壁纸',
    unlockAllDescription: '解锁所有壁纸原图下载——不管是现在的还是以后新发布的，同时去除广告。',
    upgradeToAllTitle: '升级到全部解锁',
    upgradeToAllDescription: '你已经买过 30 张额度——只需补差价就能解锁全部。',
    restorePurchases: '恢复购买',
    purchaseFailedTitle: '购买失败',
    verifyRetryButton: '重试验证',
    verifyFailedTitle: '暂时无法确认购买',
    verifyFailedMessage:
      '我们暂时没能确认这笔购买。如果你已被扣款，钱不会丢：点「重试验证」，或稍后重新打开「解锁原图」点「恢复购买」即可。如果一直失败，请在「关于」页面联系我们。',
    verifyingPurchase: '正在确认购买…',
    signInRequiredTitle: '需要登录',
    signInRequiredMessage: '购买前需要注册账号——解锁的内容会绑定在你的账号上。',
    contactTitle: '联系 Wondelle',
    contactPlaceholder: '想说点什么，或者遇到问题了？',
    contactSubmitButton: '发送',
    contactSuccessMessage: '收到啦，谢谢你的留言。',
    contactFailedMessage: '留言发送失败：',
    loadingText: '加载中…',
    accountNotSignedIn: '这台设备还没有登录。',
    accountRegisterButton: '注册',
    accountLoginButton: '登录',
    accountLoggingOut: '正在登出…',
    accountLogoutButton: '登出',
    logoutFailedTitle: '登出失败',
    accountDeleteButton: '删除账号',
    accountDeleting: '正在删除…',
    deleteAccountConfirmTitle: '确定删除账号吗？',
    deleteAccountConfirmMessage:
      '这会永久删除你的账号和所有关联数据：收藏、下载记录，以及已购买的解锁权益。删除后无法恢复，通过 Google Play 已支付的购买也不会退款。',
    deleteAccountConfirmAction: '删除',
    deleteAccountDoneTitle: '账号已删除',
    deleteAccountDoneMessage: '你的账号及相关数据已被删除。',
    deleteAccountFailedTitle: '删除账号失败',
    loginScreenTitle: '登录',
    emailPlaceholder: '邮箱',
    passwordPlaceholder: '密码',
    forgotPasswordLink: '忘记密码？',
    loggingIn: '正在登录…',
    loginButton: '登录',
    loginFailedTitle: '登录失败',
    registerScreenTitle: '注册',
    confirmPasswordPlaceholder: '确认密码',
    passwordMismatch: '两次密码不一致。',
    passwordTooShort: '密码至少需要 6 位。',
    creatingAccount: '正在创建账号…',
    createAccountButton: '创建账号',
    registrationNeedsConfirmationTitle: '需要确认注册',
    registrationNeedsConfirmationMessage: '请查看邮箱确认账号后才能使用。',
    registrationFailedTitle: '注册失败',
    resetPasswordScreenTitle: '重置密码',
    resetLinkSentMessage: '请查看邮箱里的重置密码链接。',
    sendingResetLink: '发送中…',
    sendResetLinkButton: '发送重置链接',
    setNewPasswordScreenTitle: '设置新密码',
    newPasswordPlaceholder: '新密码',
    confirmNewPasswordPlaceholder: '确认新密码',
    savingNewPassword: '保存中…',
    saveNewPasswordButton: '保存新密码',
    resetLinkInvalidError: '这个重置链接已失效或过期，请重新申请。',
    passwordUpdatedTitle: '密码已更新',
    passwordUpdatedMessage: '现在可以用新密码登录了。',
    resetPasswordFailedTitle: '密码重置失败',
  },
} as const;

export type TranslationKey = keyof typeof translations.en;

function detectSystemLanguage(): Language {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    return locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

type LanguageContextValue = {
  language: Language;
  preference: LanguagePreference;
  setPreference: (preference: LanguagePreference) => void;
  t: (key: Exclude<TranslationKey, 'unlockConfirmMessage' | 'unlockStatusUsed'>) => string;
  unlockConfirmMessage: (remaining: number) => string;
  unlockStatusUsed: (used: number, total: number) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<LanguagePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored === 'en' || stored === 'zh' || stored === 'system') {
        setPreferenceState(stored);
      }
    });
  }, []);

  const setPreference = useCallback((next: LanguagePreference) => {
    setPreferenceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const language = preference === 'system' ? detectSystemLanguage() : preference;
  const t = useCallback(
    (key: Exclude<TranslationKey, 'unlockConfirmMessage' | 'unlockStatusUsed'>) =>
      translations[language][key] as string,
    [language]
  );
  const unlockConfirmMessage = useCallback(
    (remaining: number) => translations[language].unlockConfirmMessage(remaining),
    [language]
  );
  const unlockStatusUsed = useCallback(
    (used: number, total: number) => translations[language].unlockStatusUsed(used, total),
    [language]
  );

  const value = useMemo(
    () => ({ language, preference, setPreference, t, unlockConfirmMessage, unlockStatusUsed }),
    [language, preference, setPreference, t, unlockConfirmMessage, unlockStatusUsed]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within a LanguageProvider');
  return ctx;
}

// Content display rule (2026-09-12, Kai): English setting shows English
// only, everywhere — never a Chinese line alongside it. Chinese setting
// shows Chinese only outside a wallpaper's own detail page (lists, the
// Today card), but shows both languages once you're inside the detail
// page. title_cn/story_cn are required fields (never null) — title_en/
// story_en are optional per piece of content — so falling back to the
// Chinese text when English is requested but missing for a given item
// is the only fallback that can ever be needed; the reverse can't happen.
type BilingualTitle = { title_cn: string; title_en: string | null };
type BilingualStory = { story_cn: string; story_en: string | null };

export function displayTitle(w: BilingualTitle, language: Language): string {
  return language === 'en' ? w.title_en || w.title_cn : w.title_cn;
}

export function displayStory(w: BilingualStory, language: Language): string {
  return language === 'en' ? w.story_en || w.story_cn : w.story_cn;
}

// The detail page's secondary line — null means "don't render a secondary
// line at all" (English setting, or Chinese setting with no English text
// on this item).
export function secondaryTitle(w: BilingualTitle, language: Language): string | null {
  return language === 'en' ? null : w.title_en;
}

export function secondaryStory(w: BilingualStory, language: Language): string | null {
  return language === 'en' ? null : w.story_en;
}
