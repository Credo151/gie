import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * QR facture — paiement (bas) ou vérification DGI (haut, demo).
 */
export function InvoiceQrBlock({
  url,
  size = 112,
  caption = "Scanner pour payer",
  reference = "",
  variant = "payment",
  className = "",
}) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    let cancelled = false;
    const target = String(url || "").trim();
    if (!target) {
      setDataUrl("");
      return undefined;
    }
    QRCode.toDataURL(target, {
      width: Math.max(size * 2, 120),
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#212121", light: "#ffffff" },
    })
      .then((out) => {
        if (!cancelled) setDataUrl(out);
      })
      .catch(() => {
        if (!cancelled) setDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  if (!url || !dataUrl) return null;

  const isDgi = variant === "dgi";
  const rootClass = [
    "invoice-preview-qr",
    isDgi ? "invoice-preview-qr--dgi" : "invoice-preview-qr--payment",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={rootClass}
      aria-label={isDgi ? "Code QR vérification DGI" : "Code QR de paiement"}
    >
      <img
        src={dataUrl}
        alt={isDgi ? "Code QR vérification DGI" : "Code QR paiement"}
        width={size}
        height={size}
        className="invoice-preview-qr__img"
        style={{ width: size, height: size }}
      />
      {caption ? <p className="invoice-preview-qr__caption">{caption}</p> : null}
      {reference ? (
        <p className="invoice-preview-qr__ref" title={reference}>
          {reference}
        </p>
      ) : null}
    </div>
  );
}
