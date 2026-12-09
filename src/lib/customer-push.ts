"use client";

import { db, supabaseReady } from "./supabase";
import { VAPID_PUBLIC_KEY, isIOS, isStandalone, keyBytes, registration } from "./admin-push";

/* Customer phone notifications (supabase/customer-push.sql + public/sw.js + api/_push.php).
   A signed-in customer turns on "order updates"; their orders and bookings then ping
   this device when the status changes, even with the website closed. */

export type CustomerPushState =
  | "unsupported" // this browser can't do web push
  | "ios-home-screen" // iPhone/iPad: only after "Add to Home Screen"
  | "blocked" // notifications were blocked for this site in the browser
  | "off"
  | "on";

const DISMISS_KEY = "st-updates-dismissed";
const DISMISS_DAYS = 14;

export { isIOS };

async function currentSub() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function getCustomerPushState(): Promise<CustomerPushState> {
  if (typeof window === "undefined") return "unsupported";
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!VAPID_PUBLIC_KEY;
  if (!supported) return isIOS() && !isStandalone() ? "ios-home-screen" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted" || !supabaseReady()) return "off";
  const sub = await currentSub();
  if (!sub) return "off";
  const { data, error } = await db().rpc("customer_push_has", { p_endpoint: sub.endpoint });
  return !error && data === true ? "on" : "off";
}

/** Asks the browser, then saves this device. Returns an error message, or null. */
export async function enableCustomerPush(): Promise<string | null> {
  if (!supabaseReady()) return "We couldn't connect. Please try again in a moment.";
  const state = await getCustomerPushState();
  if (state === "unsupported") return "This browser can't show notifications. Try Chrome on Android, or Safari after adding us to your Home Screen.";
  if (state === "ios-home-screen") return "ios-home-screen";
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "Notifications weren't allowed. Tap “Turn on updates” to try again.";
  try {
    const reg = await registration();
    await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
    const json = sub.toJSON();
    const { error } = await db().rpc("customer_push_subscribe", {
      p_endpoint: sub.endpoint,
      p_p256dh: json.keys?.p256dh ?? "",
      p_auth: json.keys?.auth ?? "",
      p_user_agent: navigator.userAgent.slice(0, 300),
    });
    if (error) return /customer_push_subscribe|does not exist|schema cache/i.test(error.message) ? "Order updates aren't available yet. Please try again later." : error.message;
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Could not turn on updates.";
  }
}

/** Stops order updates on this device (the team's alerts on a shared device keep working). */
export async function disableCustomerPush(): Promise<string | null> {
  try {
    const sub = await currentSub();
    if (sub) {
      const { error } = await db().rpc("customer_push_unsubscribe", { p_endpoint: sub.endpoint });
      if (error) return error.message;
    }
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Could not turn off updates.";
  }
}

/** "Not now" hides the invitation card for two weeks. */
export function promptDismissed() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    return Date.now() - t < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}
export function dismissPrompt() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    /* private mode */
  }
}
