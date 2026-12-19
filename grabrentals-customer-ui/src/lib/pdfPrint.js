/**
 * Fetch the backend-generated PDF for a booking scenario and trigger the browser print dialog.
 *
 * @param {string} bookingIdOrRef Booking UUID or reference code
 * @param {number} scenario Document scenario (1 = Estimate, 2 = Confirmed Voucher, 3 = Final Tax Invoice)
 * @returns {Promise<void>}
 */
export async function printDocumentPdf(bookingIdOrRef, scenario = 1) {
  if (typeof window === "undefined" || !bookingIdOrRef) return;

  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/+$/, "");
  const resolvedScenario = scenario === 1 || scenario === 2 || scenario === 3 ? scenario : 1;
  const pdfUrl = `${base}/api/public/bookings/${encodeURIComponent(bookingIdOrRef)}/document.pdf?scenario=${resolvedScenario}`;

  let blobUrl = null;
  let iframe = null;

  const cleanup = () => {
    if (iframe && iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
      blobUrl = null;
    }
  };

  try {
    const response = await fetch(pdfUrl, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to fetch PDF (${response.status})`);
    }

    const blob = await response.blob();
    const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
    blobUrl = URL.createObjectURL(pdfBlob);

    iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");

    await new Promise((resolve, reject) => {
      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            throw new Error("PDF iframe window unavailable");
          }
          win.focus();
          win.print();
          resolve();
        } catch (err) {
          reject(err);
        }
      };
      iframe.onerror = () => reject(new Error("Failed to load PDF into print frame"));
      iframe.src = blobUrl;
      document.body.appendChild(iframe);
    });

    // Keep the iframe alive long enough for the print preview/dialog to read it.
    setTimeout(cleanup, 60000);
  } catch (err) {
    cleanup();
    const opened = window.open(pdfUrl, "_blank", "noopener,noreferrer");
    if (!opened) {
      window.print();
    }
    throw err;
  }
}
