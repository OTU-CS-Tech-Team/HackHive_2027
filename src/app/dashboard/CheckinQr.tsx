"use client";

import { useEffect, useState } from "react";
import { mintCheckinToken } from "./actions";

const REFRESH_MS = 4 * 60 * 1000; // a bit under the 5 min token expiry

export function CheckinQr({ initialQrDataUrl }: { initialQrDataUrl: string | null }) {
  const [qrDataUrl, setQrDataUrl] = useState(initialQrDataUrl);

  useEffect(() => {
    let cancel = false;
    const refresh = async () => {
      try {
        const url = await mintCheckinToken();
        if (!cancel) setQrDataUrl(url);
      } catch {
        // Keep the last code. The rest of the passport still shows.
      }
    };
    if (!initialQrDataUrl) void refresh();
    const interval = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      cancel = true;
      clearInterval(interval);
    };
  }, [initialQrDataUrl]);

  if (!qrDataUrl) {
    return <div className="size-60" role="status" aria-label="Creating your check-in code" />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- data URL
    <img
      src={qrDataUrl}
      alt="Your check-in QR code. Show it at check-in, events, and the help desk. It refreshes every few minutes."
      width={240}
      height={240}
    />
  );
}
