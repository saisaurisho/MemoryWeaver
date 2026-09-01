import exifr from "exifr";

/**
 * Extract EXIF metadata (captured date, GPS coordinates, camera Make/Model)
 * from a raw file buffer.
 *
 * @param {Buffer} buffer - File buffer
 * @param {string} mimeType - MIME type of the file
 * @param {string} originalName - Original filename
 * @returns {Promise<{
 *   capturedAt: string|null,
 *   gps: { lat: number, lng: number }|null,
 *   cameraMake: string|null,
 *   cameraModel: string|null,
 *   locationSource: string
 * }>}
 */
export async function extractMediaMetadata(buffer, mimeType = "", originalName = "") {
  const result = {
    capturedAt: null,
    gps: null,
    cameraMake: null,
    cameraModel: null,
    locationSource: "unknown",
  };

  if (!buffer || !Buffer.isBuffer(buffer)) {
    return result;
  }

  const isImage = mimeType.startsWith("image/") || /\.(jpg|jpeg|png|heic|heif|webp|tiff|avif)$/i.test(originalName);

  if (isImage) {
    try {
      const data = await exifr.parse(buffer, {
        gps: true,
        exif: true,
        tiff: true,
        pick: [
          "DateTimeOriginal",
          "CreateDate",
          "ModifyDate",
          "latitude",
          "longitude",
          "Make",
          "Model",
        ],
      });

      if (data) {
        // 1. Captured date extraction (DateTimeOriginal > CreateDate > ModifyDate)
        const dateRaw = data.DateTimeOriginal || data.CreateDate || data.ModifyDate;
        if (dateRaw) {
          const dateObj = new Date(dateRaw);
          if (!isNaN(dateObj.getTime())) {
            result.capturedAt = dateObj.toISOString();
          }
        }

        // 2. GPS extraction
        if (
          typeof data.latitude === "number" &&
          typeof data.longitude === "number" &&
          !isNaN(data.latitude) &&
          !isNaN(data.longitude) &&
          (data.latitude !== 0 || data.longitude !== 0)
        ) {
          result.gps = {
            lat: Number(data.latitude.toFixed(6)),
            lng: Number(data.longitude.toFixed(6)),
          };
          result.locationSource = "exif";
        }

        // 3. Camera metadata
        if (data.Make) result.cameraMake = String(data.Make).trim();
        if (data.Model) result.cameraModel = String(data.Model).trim();
      }
    } catch (err) {
      // Non-fatal if EXIF parsing fails on specific image format/corruption
      console.warn(`[EXIF] Extraction skipped for ${originalName}:`, err.message);
    }
  }

  return result;
}
