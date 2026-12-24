const MIN_PASSWORD_LENGTH = 12;

export function isStrongPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
}

/**
 * Checks the Pwned Passwords corpus without disclosing the password or its
 * full SHA-1 digest. Only the first five digest characters are transmitted.
 * Fails closed when the service is unavailable.
 */
export async function assertPasswordNotBreached(password: string): Promise<void> {
  if (!isStrongPassword(password)) {
    throw new Error("كلمة المرور يجب أن تحتوي على 12 حرفًا على الأقل، وحرف كبير وصغير ورقم ورمز.");
  }

  if (!globalThis.crypto?.subtle) {
    throw new Error("المتصفح لا يدعم فحص كلمة المرور الآمن. استخدم متصفحًا حديثًا واتصال HTTPS.");
  }

  const bytes = new TextEncoder().encode(password);
  const digest = await globalThis.crypto.subtle.digest("SHA-1", bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  let response: Response;
  try {
    response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      method: "GET",
      headers: {
        "Add-Padding": "true",
        "User-Agent": "ZED-Password-Security/1.0",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new Error("تعذر الاتصال بخدمة فحص كلمات المرور المسرّبة. لم نرسل كلمة المرور، أعد المحاولة عند استقرار الإنترنت.");
  }

  if (!response.ok) {
    throw new Error("تعذر إتمام الفحص الأمني لكلمة المرور حاليًا. أعد المحاولة لاحقًا.");
  }

  const body = await response.text();
  for (const line of body.split(/\r?\n/)) {
    const [candidate, countText] = line.trim().split(":");
    if (candidate?.toUpperCase() === suffix && Number(countText) > 0) {
      throw new Error("كلمة المرور دي ظهرت في تسريبات سابقة. اختار كلمة مرور مختلفة تمامًا.");
    }
  }
}
