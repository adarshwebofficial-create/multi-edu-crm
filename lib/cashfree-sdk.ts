declare global {
  interface Window {
    Cashfree?: (opts: { mode: "sandbox" | "production" }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: "_self" | "_blank" | "_top" | "_modal";
      }) => Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: unknown }>;
    };
  }
}

let sdkPromise: Promise<void> | null = null;

export function loadCashfreeSdk(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Cashfree SDK can only load in browser."));
  }
  if (window.Cashfree) {
    return Promise.resolve();
  }
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        sdkPromise = null;
        reject(new Error("Failed to load Cashfree Checkout SDK."));
      };
      document.head.appendChild(script);
    });
  }
  return sdkPromise;
}

export async function openCashfreePopupCheckout(params: {
  paymentSessionId: string;
  mode: "sandbox" | "production";
}) {
  await loadCashfreeSdk();
  if (!window.Cashfree) {
    throw new Error("Cashfree SDK did not initialize.");
  }
  const cf = window.Cashfree({ mode: params.mode });
  return cf.checkout({
    paymentSessionId: params.paymentSessionId,
    redirectTarget: "_self",   // full-page redirect — avoids iframe CSP issues
  });
}
