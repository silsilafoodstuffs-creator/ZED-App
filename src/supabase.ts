import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? "";
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

type MutationMessage = "تم الحفظ بنجاح" | "تم التحديث بنجاح" | "تم الحذف بنجاح";

function notifySuccessfulMutation(message: MutationMessage) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("zed:toast", { detail: { message } }));
}

function wrapQueryBuilder<T extends object>(builder: T, message?: MutationMessage): T {
  return new Proxy(builder, {
    get(target, property) {
      if (property === "then") {
        const then = Reflect.get(target, property, target);
        if (typeof then !== "function") return then;
        return (resolve: (value: any) => any, reject: (reason: any) => any) =>
          then.call(target, (result: any) => {
            if (!result?.error && message) notifySuccessfulMutation(message);
            return resolve ? resolve(result) : result;
          }, reject);
      }

      const value = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;

      return (...args: any[]) => {
        const result = value.apply(target, args);
        const operationMessage: MutationMessage | undefined =
          property === "insert" || property === "upsert" ? "تم الحفظ بنجاح" :
          property === "update" ? "تم التحديث بنجاح" :
          property === "delete" ? "تم الحذف بنجاح" : undefined;

        if (result && typeof result === "object") {
          return wrapQueryBuilder(result, operationMessage || message);
        }
        return result;
      };
    },
  });
}

const rawClient = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const supabase = rawClient
  ? new Proxy(rawClient, {
      get(target, property) {
        if (property === "from") {
          return (table: string) => wrapQueryBuilder(target.from(table));
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    })
  : null;
