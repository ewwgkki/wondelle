import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdBanner } from '@/components/ad-banner';
import { SharePoster, type SharePosterHandle } from '@/components/share-poster';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WallpaperPage } from '@/components/wallpaper-page';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { canDownloadOriginal, fetchEntitlementSummary, spendCredit } from '@/lib/entitlements';
import { addCachedFavorite, getCachedFavoriteIds, removeCachedFavorite } from '@/lib/favorites-cache';
import { useLanguage } from '@/lib/i18n';
import { ensureAnonymousSession, freeDownloadImageUrl, queryWithJwtRetry, supabase, type Wallpaper } from '@/lib/supabase';
import { openShareSheet } from '@/lib/share';
import { fetchDayIds, fetchNewerWallpaper, fetchOlderWallpaper } from '@/lib/wallpaper-order';

const SWIPE_COMMIT_RATIO = 0.2;
const SWIPE_COMMIT_VELOCITY = 800;

type WallpaperDetailViewProps = {
  // The [id] route: the wallpaper to open. Swiping walks the whole
  // published list (see lib/wallpaper-order.ts for the order), fetching
  // each neighbor as it's needed.
  initialId?: string;
  // Today: every wallpaper published on the current day, in day_order.
  // Swiping stays inside this list — browsing older days is Archive's job,
  // and a Today that could swipe into yesterday would be left showing an
  // older day under the "Today" label. With a single item there's nothing
  // to swipe to, so the gesture is off entirely (the usual one-per-day
  // case looks exactly like it did before multi-wallpaper days existed).
  // With more than one, each page also shows a "1 / 2" pager (the [id]
  // route shows the same pager for sets, see pagerFor).
  dayItems?: Wallpaper[];
  // Called when a swipe changes the centered wallpaper. The [id] route
  // passes router.setParams so its URL stays in sync (deep-linkable, and
  // the back gesture lands somewhere sane). Today passes nothing.
  onWallpaperChange?: (id: string) => void;
  // Today needs its own header row (MenuButton) above the swipeable
  // content; the [id] route has none (headerShown: false at the Stack
  // level, back navigation is the system back gesture).
  header?: ReactNode;
  // Extra bottom padding for the swipeable content, threaded down to each
  // WallpaperPage. The [id] route is a sibling Stack.Screen with the tab
  // bar hidden entirely, so it needs none (default 0). Today stays nested
  // under (tabs) with the tab bar always visible, so it passes
  // BottomTabInset + Spacing.three — the same clearance Archive/Favorites
  // already give their own scroll content, since nothing here otherwise
  // reserves space for that persistent tab bar.
  contentBottomInset?: number;
};

export function WallpaperDetailView({
  initialId,
  dayItems,
  onWallpaperChange,
  header,
  contentBottomInset,
}: WallpaperDetailViewProps) {
  const swipeEnabled = dayItems ? dayItems.length > 1 : true;
  const router = useRouter();
  // Three page slots, each holding one wallpaper. A swipe never moves a
  // wallpaper from one slot to another: it rotates which slot plays which
  // role (newer / center / older), so the page that just slid into view
  // keeps the very Image view it was already showing. The old design kept
  // the roles fixed and swapped each slot's data instead, which pointed the
  // center Image at a new URL right as the swipe landed — Android then
  // re-decoded it and showed one blank frame, the quick flash Kai saw on
  // the newly-landed image (2026-11-10).
  const [slots, setSlots] = useState<[Wallpaper | null, Wallpaper | null, Wallpaper | null]>([null, null, null]);
  // Which slot is the center. Slot (center + 1) % 3 is the older neighbor
  // (right of center), (center + 2) % 3 the newer one (left of center).
  const [centerSlot, setCenterSlot] = useState(1);
  const wallpaper = slots[centerSlot];
  const prevWallpaper = slots[(centerSlot + 1) % 3];
  const nextWallpaper = slots[(centerSlot + 2) % 3];
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Liked / favorited state and like counts, per wallpaper id, for every
  // page in the carousel (not just the center) — see WallpaperPage's status
  // prop. likeCountById overrides the like_count the row was fetched with,
  // once this device has liked/unliked it.
  const [likedById, setLikedById] = useState<Record<string, boolean>>({});
  const [favoritedById, setFavoritedById] = useState<Record<string, boolean>>({});
  const [likeCountById, setLikeCountById] = useState<Record<string, number>>({});
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const { t, language, unlockConfirmMessage } = useLanguage();
  const windowWidth = useWindowDimensions().width;
  const pageWidth = Math.min(windowWidth, MaxContentWidth);
  // Matches WallpaperPage's own imageWrapper (paddingTop + paddingHorizontal),
  // its image (aspectRatio 9/19.5, rendered at 90% width — see that file's
  // comment) so the swipe-gesture zone lines up with where the image
  // actually renders — swiping only works there, not over the story text
  // below it. See the swipeGesture comment for why.
  const imageAreaHeight = Spacing.three + (pageWidth - Spacing.four * 2) * 0.9 * (19.5 / 9);
  const dragX = useSharedValue(0);
  // Tracks the CENTER page's own scroll offset (only it gets this prop —
  // see WallpaperPage's comment). touchY alone isn't enough to know whether
  // a touch is "on the image": that check is against the page's unscrolled
  // layout, so once the user has scrolled down into the story text, a touch
  // near the top of the *screen* still reads as within the image's
  // unscrolled bounds even though the image itself has scrolled off. The
  // gesture below fails outright whenever this is > 0, i.e. whenever the
  // image isn't fully in view, regardless of where onscreen the touch is.
  const centerScrollY = useSharedValue(0);
  // True from the moment a swipe commits (commitSwipe starts animating
  // dragX to the full commit position) until finalizeSwipe's data has
  // landed and the reset effect below has run. Gates new gestures in
  // onTouchesDown so nothing can start a new drag — and therefore
  // interrupt the in-flight commit animation — before that animation's
  // completion callback has fired and finalizeSwipe has actually run. See
  // commitSwipe's own comment for why an interrupted animation is the
  // specific failure this guards against.
  const swipeInFlight = useSharedValue(false);
  const initializedRef = useRef(false);

  // Older/newer neighbor of a wallpaper. Today resolves these from its own
  // dayItems list (never leaving the current day); the [id] route asks the
  // database, across all days.
  const resolveOlder = useCallback(
    async (from: Wallpaper): Promise<Wallpaper | null> => {
      if (!dayItems) return fetchOlderWallpaper(from);
      const index = dayItems.findIndex((w) => w.id === from.id);
      return index < 0 ? null : (dayItems[index + 1] ?? null);
    },
    [dayItems]
  );
  const resolveNewer = useCallback(
    async (from: Wallpaper): Promise<Wallpaper | null> => {
      if (!dayItems) return fetchNewerWallpaper(from);
      const index = dayItems.findIndex((w) => w.id === from.id);
      return index <= 0 ? null : (dayItems[index - 1] ?? null);
    },
    [dayItems]
  );

  // Seeds the center page plus its two neighbors once, from whatever this
  // view mounted with. After that, swiping promotes already-fetched
  // neighbor data locally instead of re-fetching — see finalizeSwipe — so
  // this never needs to re-run for a later prop change (Today's
  // key={...} in (tabs)/index.tsx forces a remount instead of relying on
  // this effect noticing changed props).
  useEffect(() => {
    if (initializedRef.current) return;
    if (dayItems) {
      initializedRef.current = true;
      const first = dayItems[0] ?? null;
      setSlots([null, first, dayItems[1] ?? null]);
      setLoading(false);
      return;
    }
    if (!initialId) return;
    initializedRef.current = true;
    setLoading(true);
    (async () => {
      const { data, error: centerError } = await queryWithJwtRetry(() =>
        supabase.from('wallpapers').select('*').eq('id', initialId).maybeSingle<Wallpaper>()
      );
      if (centerError) setError(centerError.message);
      else setSlots([null, data ?? null, null]);
      setLoading(false);
      if (!data) return;
      const [older, newer] = await Promise.all([fetchOlderWallpaper(data), fetchNewerWallpaper(data)]);
      setSlots([newer, data, older]);
    })();
    // Mount-only by design (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId, dayItems]);

  // What actually caused the "old page flashes right as you let go" bug,
  // found by Kai pinpointing the exact moment (release, not mid-drag) after
  // three earlier fixes all targeted mid-drag touch data instead: the old
  // design swapped the React data FIRST (setWallpaper etc., promoting the
  // neighbor to center) and THEN renormalized dragX (shifted it by one page
  // width) so the spring only had to cover whatever distance remained from
  // the live drag. But a commit routinely happens well before dragX gets
  // anywhere near a full page width — SWIPE_COMMIT_RATIO is 0.2, and a fast
  // flick can commit from almost no travel at all. Renormalizing a small
  // dragX by a full page width lands far short of 0, so right at the
  // moment of commit — before the spring has moved at all — the transform
  // was already pointing mostly at the OLD data (just relocated to the
  // "prev"/"next" slot instead of center), and the spring then had to
  // cover most of a page width to reach the new center. That's not a data
  // race or bad touch sample: it's the animation legitimately starting
  // from a position dominated by the old page, every single time, because
  // the live-drag distance at commit time is rarely close to a full page
  // width.
  //
  // Fixed by reordering rather than patching: animate dragX to the FULL
  // commit position first, while the data is still whatever it was during
  // the drag (so every frame of the animation shows genuinely correct,
  // already-mounted content — nothing to flash) — then swap the React data
  // only once that animation has actually finished. swipeInFlight (see its
  // own comment) is what makes this safe against the original reason the
  // codebase moved away from completion-callback-driven commits: a new
  // gesture starting before the callback fires would silently cancel it,
  // leaving the promotion never run. With onTouchesDown refusing a new
  // gesture for as long as swipeInFlight is true, nothing can interrupt
  // this animation before its callback runs.
  // Mirrors centerSlot on the UI thread. The commit animation's completion
  // worklet flips it together with resetting dragX to 0, in the same frame,
  // so the landed page stays exactly where it is on screen (its slot
  // becomes the center at offset 0 at the same moment the drag offset
  // goes away). React catches up afterwards in finalizeSwipe; nothing it
  // changes is visible, it only refills the far slot that's now off-screen.
  const centerSlotSV = useSharedValue(1);
  const pendingResetRef = useRef(false);
  // Guards late neighbor fetches: only fill the slot if the user hasn't
  // swiped on again since that fetch started.
  const centerIdRef = useRef<string | null>(null);
  centerIdRef.current = wallpaper?.id ?? null;

  const finalizeSwipe = useCallback(
    (direction: 'next' | 'prev') => {
      centerScrollY.value = 0;
      const landed = direction === 'next' ? nextWallpaper : prevWallpaper;
      if (!landed) return;
      const newCenter = direction === 'next' ? (centerSlot + 2) % 3 : (centerSlot + 1) % 3;
      // After the rotation, the slot that held the far neighbor (on the
      // opposite side) becomes the new neighbor beyond the landed page.
      const refill = direction === 'next' ? (newCenter + 2) % 3 : (newCenter + 1) % 3;
      setCenterSlot(newCenter);
      setSlots((prev) => {
        const next = [...prev] as typeof prev;
        next[refill] = null;
        return next;
      });
      pendingResetRef.current = true;
      onWallpaperChange?.(landed.id);
      (direction === 'next' ? resolveNewer(landed) : resolveOlder(landed)).then((neighbor) => {
        if (centerIdRef.current !== landed.id) return;
        setSlots((prev) => {
          const next = [...prev] as typeof prev;
          next[refill] = neighbor;
          return next;
        });
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [centerSlot, prevWallpaper, nextWallpaper, onWallpaperChange, resolveNewer, resolveOlder]
  );

  const commitSwipe = useCallback(
    (direction: 'next' | 'prev', velocity: number) => {
      swipeInFlight.value = true;
      const target = direction === 'next' ? pageWidth : -pageWidth;
      dragX.value = withSpring(target, { velocity, damping: 22, stiffness: 220, overshootClamping: true }, (finished) => {
        if (finished) {
          centerSlotSV.value = (centerSlotSV.value + (direction === 'next' ? 2 : 1)) % 3;
          dragX.value = 0;
          runOnJS(finalizeSwipe)(direction);
        }
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageWidth, finalizeSwipe]
  );

  // New gestures stay blocked until React has caught up with the rotation
  // (the gesture's clamping reads prevWallpaper/nextWallpaper from React).
  useEffect(() => {
    if (!pendingResetRef.current) return;
    pendingResetRef.current = false;
    swipeInFlight.value = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerSlot]);

  const panGesture = Gesture.Pan()
    .enabled(swipeEnabled)
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onTouchesDown((e, stateManager) => {
      // Reject the gesture outright for touches starting below the image —
      // NOT the same as the overlay-view approach tried before, which
      // physically sat on top of the page and ate every touch that landed
      // on it (including scroll starts), breaking vertical scrolling
      // entirely. Failing here, before the gesture ever activates, means
      // gesture-handler never claims the touch — it falls through to
      // whatever's underneath exactly as if this gesture didn't exist, so
      // the page's own ScrollView keeps handling scroll/taps normally.
      //
      // Scroll offset first: once the center page is scrolled at all, the
      // image is no longer on screen at all, so no touch can legitimately
      // be "on the image" regardless of its raw screen Y — checking
      // touchY alone here previously still let a swipe fire while scrolled
      // into the story text, which is exactly what caused a stale scroll
      // offset in a reused page slot to flash the old page's image at the
      // moment of the swipe (each of the 3 pages is a persistent ScrollView
      // instance whose data swaps rather than remounting).
      if (centerScrollY.value > 0) {
        stateManager.fail();
        return;
      }
      // A previous swipe's commit animation hasn't finished yet — see
      // swipeInFlight's own comment. Refusing a new gesture here means
      // that animation can never be interrupted before its completion
      // callback runs.
      if (swipeInFlight.value) {
        stateManager.fail();
        return;
      }
      const touchY = e.allTouches[0]?.y ?? 0;
      if (touchY > imageAreaHeight) stateManager.fail();
    })
    .onUpdate((e) => {
      // Right swipe reveals the newer neighbor (on the left in the row
      // below), left swipe reveals the older one (on the right) — matches
      // Kai's expectation that left = older, right = newer.
      let next = e.translationX;
      if (next > 0 && !nextWallpaper) next = 0;
      if (next < 0 && !prevWallpaper) next = 0;
      dragX.value = next;
    })
    .onEnd((e) => {
      const distanceThreshold = pageWidth * SWIPE_COMMIT_RATIO;
      const isQuickFlick = Math.abs(e.velocityX) > SWIPE_COMMIT_VELOCITY;
      const commitNext = (dragX.value >= distanceThreshold || (isQuickFlick && e.velocityX > 0)) && nextWallpaper;
      const commitPrev = (dragX.value <= -distanceThreshold || (isQuickFlick && e.velocityX < 0)) && prevWallpaper;
      if (commitNext) {
        runOnJS(commitSwipe)('next', e.velocityX);
      } else if (commitPrev) {
        runOnJS(commitSwipe)('prev', e.velocityX);
      } else {
        // Didn't cross the threshold — spring back to center, carrying the
        // release velocity so it doesn't feel like it's fighting the
        // motion. overshootClamping for the same reason as the commit
        // spring above: a fast flick that didn't quite cross the commit
        // threshold can still carry enough velocity to swing dragX past 0
        // and into the neighbor's territory before swinging back.
        dragX.value = withSpring(0, { velocity: e.velocityX, overshootClamping: true });
      }
    });

  // "1 / 3" pager for any page whose day is a set of images. Today already
  // has its day's list (dayItems); the [id] route looks each visible day up
  // once and caches it, so opening a set from Archive shows there's more
  // to swipe to. Every page gets its own pager (not just the center one) so
  // the neighbor sliding in during a drag already shows where it lands.
  const [dayIdsByDate, setDayIdsByDate] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (dayItems) return;
    const dates = [wallpaper?.date, prevWallpaper?.date, nextWallpaper?.date].filter(
      (date): date is string => !!date && !(date in dayIdsByDate)
    );
    for (const date of new Set(dates)) {
      fetchDayIds(date).then((ids) => setDayIdsByDate((prev) => ({ ...prev, [date]: ids })));
    }
    // dayIdsByDate is only read to skip already-cached dates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayItems, wallpaper?.date, prevWallpaper?.date, nextWallpaper?.date]);

  const pagerFor = (w: Wallpaper | null) => {
    if (!w) return undefined;
    const ids = dayItems ? dayItems.map((item) => item.id) : dayIdsByDate[w.date];
    if (!ids || ids.length < 2) return undefined;
    const index = ids.indexOf(w.id);
    return index < 0 ? undefined : { index, count: ids.length };
  };

  // Each slot sits at offset -1 (newer, left), 0 (center) or +1 (older,
  // right) pages from the center, plus the live drag.
  const slotOffset = (slot: number, center: number) => {
    'worklet';
    return ((slot - center + 4) % 3) - 1;
  };
  const slot0Style = useAnimatedStyle(() => ({
    transform: [{ translateX: slotOffset(0, centerSlotSV.value) * pageWidth + dragX.value }],
  }));
  const slot1Style = useAnimatedStyle(() => ({
    transform: [{ translateX: slotOffset(1, centerSlotSV.value) * pageWidth + dragX.value }],
  }));
  const slot2Style = useAnimatedStyle(() => ({
    transform: [{ translateX: slotOffset(2, centerSlotSV.value) * pageWidth + dragX.value }],
  }));
  const slotStyles = [slot0Style, slot1Style, slot2Style];

  useEffect(() => {
    if (!wallpaper) return;
    ensureAnonymousSession()
      .then(() => supabase.rpc('increment_wallpaper_view', { target_id: wallpaper.id }))
      .catch(() => {});
  }, [wallpaper]);

  // Looks up liked/favorited for each page that comes into the carousel,
  // once per wallpaper. Neighbors are looked up too, so their action bar is
  // already right while they slide in.
  const statusRequestedRef = useRef(new Set<string>());
  useEffect(() => {
    const pending = slots.filter((w): w is Wallpaper => !!w && !statusRequestedRef.current.has(w.id));
    if (pending.length === 0) return;
    for (const w of pending) statusRequestedRef.current.add(w.id);
    (async () => {
      const session = await ensureAnonymousSession().catch(() => null);
      if (!session) return;
      const ids = pending.map((w) => w.id);
      const [{ data: likeRows }, { data: favoriteRows }, cachedIds] = await Promise.all([
        supabase.from('likes').select('wallpaper_id').eq('user_id', session.user.id).in('wallpaper_id', ids),
        supabase.from('favorites').select('wallpaper_id').eq('user_id', session.user.id).in('wallpaper_id', ids),
        getCachedFavoriteIds(),
      ]);
      const liked = new Set((likeRows ?? []).map((r: { wallpaper_id: string }) => r.wallpaper_id));
      const favorited = new Set((favoriteRows ?? []).map((r: { wallpaper_id: string }) => r.wallpaper_id));
      // Falls back to the local device cache (see favorites-cache.ts) when
      // the server has no row — covers a freshly-created anonymous session
      // (every logout makes a new one) that still has this favorited from
      // earlier on this device.
      setLikedById((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, liked.has(id)])) }));
      setFavoritedById((prev) => ({
        ...prev,
        ...Object.fromEntries(ids.map((id) => [id, favorited.has(id) || cachedIds.includes(id)])),
      }));
    })();
  }, [slots]);

  const statusFor = (w: Wallpaper | null) => ({
    liked: w ? !!likedById[w.id] : false,
    likeCount: w ? (likeCountById[w.id] ?? w.like_count ?? 0) : 0,
    favorited: w ? !!favoritedById[w.id] : false,
  });

  const toggleFavorite = useCallback(async () => {
    if (!wallpaper || favoriteBusy) return;
    const favorited = !!favoritedById[wallpaper.id];
    setFavoriteBusy(true);
    try {
      const session = await ensureAnonymousSession();
      if (favorited) {
        await supabase
          .from('favorites')
          .delete()
          .eq('wallpaper_id', wallpaper.id)
          .eq('user_id', session.user.id);
        await removeCachedFavorite(wallpaper.id);
      } else {
        await supabase
          .from('favorites')
          .insert({ wallpaper_id: wallpaper.id, user_id: session.user.id });
        await addCachedFavorite(wallpaper.id);
      }
      setFavoritedById((prev) => ({ ...prev, [wallpaper.id]: !favorited }));
    } catch (err) {
      console.warn('Failed to toggle favorite:', err);
    } finally {
      setFavoriteBusy(false);
    }
  }, [wallpaper, favoritedById, favoriteBusy]);

  // Optimistic: the thumb and count change on tap, and roll back if the
  // write fails. The count shown is this device's view (fetched count plus
  // its own change); the database trigger keeps the real total.
  const toggleLike = useCallback(async () => {
    if (!wallpaper || likeBusy) return;
    const id = wallpaper.id;
    const wasLiked = !!likedById[id];
    const before = likeCountById[id] ?? wallpaper.like_count ?? 0;
    const after = Math.max(0, before + (wasLiked ? -1 : 1));
    setLikeBusy(true);
    setLikedById((prev) => ({ ...prev, [id]: !wasLiked }));
    setLikeCountById((prev) => ({ ...prev, [id]: after }));
    try {
      const session = await ensureAnonymousSession();
      const { error: likeError } = wasLiked
        ? await supabase.from('likes').delete().eq('wallpaper_id', id).eq('user_id', session.user.id)
        : await supabase.from('likes').insert({ wallpaper_id: id, user_id: session.user.id });
      // 23505 = already liked (e.g. from a second tap racing the first, or
      // state fetched before a like on another screen) — the end state is
      // "liked", which is what the UI already shows.
      if (likeError && likeError.code !== '23505') throw likeError;
    } catch (err) {
      console.warn('Failed to toggle like:', err);
      setLikedById((prev) => ({ ...prev, [id]: wasLiked }));
      setLikeCountById((prev) => ({ ...prev, [id]: before }));
    } finally {
      setLikeBusy(false);
    }
  }, [wallpaper, likedById, likeCountById, likeBusy]);

  // Off-screen poster renderer used by share() — see share-poster.tsx.
  const posterRef = useRef<SharePosterHandle>(null);
  const share = useCallback(async () => {
    if (!wallpaper || sharing || !posterRef.current) return;
    setSharing(true);
    try {
      const posterUri = await posterRef.current.capture(wallpaper, language);
      await openShareSheet(wallpaper, language, posterUri, t('shareTextCopied'));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('shareFailedTitle'), `${t('shareFailedMessage')}${message}`);
    } finally {
      setSharing(false);
    }
  }, [wallpaper, sharing, language, t]);

  const saveToDevice = useCallback(async () => {
    if (!wallpaper || saving) return;
    setSaving(true);
    try {
      // Write-only: this app only ever saves into the gallery, never reads
      // it. On Android 13+ that asks for nothing at all (saves go through
      // MediaStore), so the READ_MEDIA_* permissions Google Play scrutinizes
      // are neither declared nor needed — see blockedPermissions in app.json.
      const { status, canAskAgain } = await MediaLibrary.requestPermissionsAsync(true);
      if (status !== 'granted') {
        Alert.alert(
          t('permissionNeededTitle'),
          canAskAgain ? t('permissionNeededAskAgain') : t('permissionNeededSettings')
        );
        return;
      }

      // Entitlement-aware download: originals are served to anyone who
      // already has this wallpaper unlocked (individually or via a
      // full-unlock purchase covering its publish date). Otherwise, a user
      // with unlock credits left is offered a confirm dialog to spend one;
      // declining, or having zero credits, falls back to the same
      // compressed download everyone got before this feature existed —
      // deriving the extension from the actual URL rather than hardcoding
      // .png, since the compressed copy is a .jpg.
      const canOriginal = await canDownloadOriginal(wallpaper.id).catch(() => false);
      let downloadUrl = freeDownloadImageUrl(wallpaper);

      if (canOriginal) {
        downloadUrl = wallpaper.image_url;
      } else {
        const { fullUnlockBefore, creditsPurchased, creditsUsed } = await fetchEntitlementSummary().catch(() => ({
          fullUnlockBefore: null,
          creditsPurchased: 0,
          creditsUsed: 0,
        }));
        const remaining = creditsPurchased - creditsUsed;
        if (!fullUnlockBefore && remaining > 0) {
          const confirmed = await new Promise<boolean>((resolve) => {
            Alert.alert(
              t('unlockConfirmTitle'),
              unlockConfirmMessage(remaining - 1),
              [
                { text: t('unlockCancelButton'), style: 'cancel', onPress: () => resolve(false) },
                { text: t('unlockConfirmButton'), onPress: () => resolve(true) },
              ],
              { cancelable: true, onDismiss: () => resolve(false) }
            );
          });
          if (confirmed) {
            await spendCredit(wallpaper.id);
            downloadUrl = wallpaper.image_url;
          }
        } else if (!fullUnlockBefore) {
          // No credits left (or never purchased any) and no full unlock.
          // Blocks on the user's choice — an earlier fire-and-forget
          // version of this alert got covered almost instantly by the
          // "Saved" alert once the (near-instant) compressed download
          // finished, so nobody ever actually saw it. Three outcomes:
          // dismiss/cancel (do nothing), download the compressed version
          // anyway, or go to the paywall instead of downloading at all.
          const choice = await new Promise<'download' | 'unlock' | 'cancel'>((resolve) => {
            Alert.alert(
              t('getOriginalPrompt'),
              t('outOfCreditsMessage'),
              [
                { text: t('unlockCancelButton'), style: 'cancel', onPress: () => resolve('cancel') },
                { text: t('downloadCompressedButton'), onPress: () => resolve('download') },
                { text: t('getOriginalLink'), onPress: () => resolve('unlock') },
              ],
              { cancelable: true, onDismiss: () => resolve('cancel') }
            );
          });
          if (choice === 'unlock') {
            router.push('/menu/unlock');
            return;
          }
          if (choice === 'cancel') {
            return;
          }
        }
      }

      const extension = downloadUrl.split('.').pop()?.split('?')[0] || 'jpg';
      const daySuffix = wallpaper.day_order > 1 ? `-${wallpaper.day_order}` : '';
      const localUri = FileSystem.cacheDirectory + `wondelle-${wallpaper.date}${daySuffix}.${extension}`;
      let downloadedUri: string;
      try {
        const result = await FileSystem.downloadAsync(downloadUrl, localUri);
        downloadedUri = result.uri;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        Alert.alert(t('downloadFailedTitle'), `${t('downloadFailedMessage')}${message}`);
        return;
      }

      try {
        await MediaLibrary.saveToLibraryAsync(downloadedUri);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        Alert.alert(t('saveFailedTitle'), `${t('saveFailedMessage')}${message}`);
        return;
      }

      const session = await ensureAnonymousSession().catch(() => null);
      if (session) {
        await supabase
          .from('downloads')
          .insert({ wallpaper_id: wallpaper.id, user_id: session.user.id })
          .then(
            () => {},
            () => {}
          );
      }

      Alert.alert(t('savedTitle'), t('savedMessage'));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('somethingWrongTitle'), message);
    } finally {
      setSaving(false);
    }
  }, [wallpaper, saving, t, unlockConfirmMessage]);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        {header}
        {loading && <ThemedText type="title">Loading…</ThemedText>}
        {error && <ThemedText>Couldn't load this wallpaper: {error}</ThemedText>}
        {!loading && !error && !wallpaper && <ThemedText>Not found.</ThemedText>}

        {wallpaper && (
          <ThemedView style={styles.viewport}>
            {/*
              The gesture's onTouchesDown (above) rejects touches starting
              below imageAreaHeight, so only swipes beginning on the image
              actually drive the page-turn — the story text below scrolls
              normally and no longer triggers page navigation. Each of the
              three pages is its own independently-scrolling ScrollView;
              without this restriction, swiping while scrolled down into the
              text would drag in a neighbor whose scroll position had never
              been touched (so it shows its image, scrolled to top), landing
              somewhere that didn't match where the text had been scrolled
              to. GestureDetector wraps the row directly (not a separate
              overlay) so gesture-handler's native pan/scroll coexistence
              still works — a prior attempt used a separate absolutely-
              positioned overlay for this, which physically sat on top of
              the page and silently ate every touch landing on it, including
              scroll starts, breaking scrolling entirely.
            */}
            <GestureDetector gesture={panGesture}>
              <Animated.View style={styles.pagesRow}>
                {slots.map((slotWallpaper, slot) => {
                  const isCenter = slot === centerSlot;
                  return (
                    <Animated.View key={slot} style={[styles.slot, { width: pageWidth }, slotStyles[slot]]}>
                      <WallpaperPage
                        wallpaper={slotWallpaper}
                        width={pageWidth}
                        pager={pagerFor(slotWallpaper)}
                        scrollY={isCenter ? centerScrollY : undefined}
                        status={statusFor(slotWallpaper)}
                        actions={
                          isCenter
                            ? {
                                saving,
                                sharing,
                                onShare: share,
                                onToggleLike: toggleLike,
                                onToggleFavorite: toggleFavorite,
                                onSave: saveToDevice,
                              }
                            : undefined
                        }
                        bottomInset={contentBottomInset}
                      />
                    </Animated.View>
                  );
                })}
              </Animated.View>
            </GestureDetector>
          </ThemedView>
        )}
        <AdBanner />
        <SharePoster ref={posterRef} />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  viewport: {
    flex: 1,
    overflow: 'hidden',
  },
  pagesRow: {
    flex: 1,
  },
  // All three slots share the same box; only their translateX differs.
  slot: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
});
