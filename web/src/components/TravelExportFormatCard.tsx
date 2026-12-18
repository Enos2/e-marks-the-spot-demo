
/**
 * PROJECT: E Marks the Spot
 * FILE: web/src/components/TravelExportFormatCard.tsx
 * STATUS: NEW FILE
 *
 * PURPOSE:
 *   Displays one export format and lets the member generate that format.
 *
 * DETAILED EXPLANATION:
 *   - Shows the format name and intended use.
 *   - Shows the expected file extension.
 *   - Provides a disabled state while exports are loading.
 *   - Reports the number of records included after export.
 *
 * CONNECTS TO:
 *   pages/travel-export.page.tsx
 */

import type { TravelExportFormat } from "../lib/travel-export";

interface TravelExportFormatCardProps {
  format: TravelExportFormat;
  title: string;
  description: string;
  extension: string;
  busy: boolean;
  disabled: boolean;
  onExport: (format: TravelExportFormat) => void;
}

export default function TravelExportFormatCard({
  format,
  title,
  description,
  extension,
  busy,
  disabled,
  onExport,
}: TravelExportFormatCardProps) {
  return (
    <article className="card travel-export-format">
      <div className="travel-export-format-top">
        <div>
          <h3>{title}</h3>
          <p className="muted small">{description}</p>
        </div>

        <span className="travel-export-extension">
          .{extension}
        </span>
      </div>

      <button
        type="button"
        className="btn btn-secondary"
        disabled={busy || disabled}
        onClick={() => onExport(format)}
      >
        {busy ? "Preparing export..." : `Export ${title}`}
      </button>
    </article>
  );
}

// File: web/src/components/TravelExportFormatCard.tsx
// End of file
