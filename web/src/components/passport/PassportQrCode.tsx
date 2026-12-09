"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { buildPassportUrl } from "@/domain/passport";
import type { FacilityId, MedicineId } from "@/domain/types";

interface PassportQrCodeProps {
  readonly medicineId: MedicineId;
  readonly facilityId?: FacilityId;
  readonly medicineName: string;
}

const emptySubscribe = () => () => {};

export function PassportQrCode({
  medicineId,
  facilityId,
  medicineName,
}: PassportQrCodeProps) {
  const browserOrigin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? browserOrigin;
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [pngDataUrl, setPngDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const urlInfo = buildPassportUrl({
    baseUrl: origin,
    medicineId,
    facilityId,
  });

  useEffect(() => {
    let active = true;
    const target = urlInfo.fullUrl;

    QRCode.toString(target, {
      type: "svg",
      margin: 1,
      width: 140,
      color: {
        dark: "#18232D",
        light: "#FFFFFF",
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup("");
      });

    QRCode.toDataURL(target, {
      margin: 2,
      width: 320,
      color: {
        dark: "#18232D",
        light: "#FFFFFF",
      },
    })
      .then((dataUrl) => {
        if (active) setPngDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setPngDataUrl("");
      });

    return () => {
      active = false;
    };
  }, [urlInfo.fullUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(urlInfo.fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="p-4 rounded-lg bg-[var(--mnx-surface-secondary)] border border-[var(--mnx-border)] flex flex-col sm:flex-row items-start sm:items-center gap-4">
      <div
        style={{ boxShadow: "var(--mnx-shadow-sm)" }}
        className="bg-[#FFFFFF] p-3 rounded-md border border-[var(--mnx-border)] shrink-0"
      >
        {svgMarkup ? (
          <div
            className="w-[120px] h-[120px] [&>svg]:w-full [&>svg]:h-full"
            aria-label={`QR code linking to Medicine Passport for ${medicineName}`}
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        ) : (
          <div className="w-[120px] h-[120px] flex items-center justify-center text-[11px] text-[#52616B]">
            Generating QR…
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        <div>
          <div className="text-[13px] font-semibold text-[var(--mnx-text-primary)]">
            Scannable Medicine Passport QR
          </div>
          <div className="font-mono text-[11.5px] text-[var(--mnx-text-secondary)] break-all mt-0.5">
            {urlInfo.fullUrl}
          </div>
        </div>

        {urlInfo.isLocalhost && (
          <p className="text-[11.5px] text-[var(--mnx-warning-text)]">
            Running on localhost: cross-device smartphone scanning requires a reachable deployed URL.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            {copied ? "Copied link" : "Copy passport link"}
          </button>

          {pngDataUrl && (
            <a
              href={pngDataUrl}
              download={`mednexus-passport-${medicineId}.png`}
              className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
            >
              Download QR
            </a>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-surface)] hover:bg-[var(--mnx-surface-hover)] border border-[var(--mnx-border)] text-[12px] font-medium text-[var(--mnx-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Print passport
          </button>

          <a
            href={urlInfo.path}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-md bg-[var(--mnx-primary)] hover:bg-[var(--mnx-primary-hover)] text-[var(--mnx-on-primary)] text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnx-focus)]"
          >
            Open standalone route
          </a>
        </div>
      </div>
    </div>
  );
}
