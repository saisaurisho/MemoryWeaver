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
 *   capturedAtSource: string|null,
 *   capturedAtPrecision: string|null,
 *   timezoneKnown: boolean,
 *   gps: { lat: number, lng: number }|null,
 *   cameraMake: string|null,
 *   cameraModel: string|null,
 *   locationSource: string
 * }>}
 */
export async function extractMediaMetadata(buffer, mimeType = "", originalName = "") {
  const result = {
    capturedAt: null,
    capturedAtSource: null,
    capturedAtPrecision: null,
    timezoneKnown: false,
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
        // 1. Captured date extraction (DateTimeOriginal > CreateDate > ModifyDate).
        //
        //    IMPORTANT: EXIF timestamps carry NO timezone information -
        //    exifr constructs its Date object from the raw (year, month,
        //    day, hour, minute, second) components using the JS Date
        //    constructor's LOCAL-time overload, so dateObj.getFullYear()/
        //    getHours()/etc. below give back exactly what the camera
        //    wrote, unshifted. The previous implementation called
        //    dateObj.toISOString(), which converts through UTC using the
        //    SERVER's timezone offset - that silently mislabels the
        //    instant (e.g. a camera in India writing "14:30" would come
        //    out as a different wall-clock hour if the server runs in a
        //    different timezone). We keep the naive wall-clock reading
        //    instead and say so explicitly via capturedAtPrecision/
        //    timezoneKnown, rather than claiming false UTC precision.
        let dateRaw = null;
        let dateSource = null;
        if (data.DateTimeOriginal) { dateRaw = data.DateTimeOriginal; dateSource = "exif_datetimeoriginal"; }
        else if (data.CreateDate) { dateRaw = data.CreateDate; dateSource = "exif_createdate"; }
        else if (data.ModifyDate) { dateRaw = data.ModifyDate; dateSource = "exif_modifydate"; }

        if (dateRaw) {
          const dateObj = new Date(dateRaw);
          if (!isNaN(dateObj.getTime())) {
            result.capturedAt = formatNaiveLocalIso(dateObj);
            result.capturedAtSource = dateSource;
            result.capturedAtPrecision = "naive_local";
            result.timezoneKnown = false; // no OffsetTimeOriginal/provider tz in this EXIF read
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

/**
 * Formats a Date object using its LOCAL getters (year/month/day/hour/
 * minute/second) with no trailing "Z"/offset - i.e. a naive ISO-8601
 * string. Deliberately NOT dateObj.toISOString(), which would convert
 * through UTC using the server's timezone and silently shift the value -
 * see the capturedAt comment above.
 */
function formatNaiveLocalIso(dateObj) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}` +
    `T${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`
  );
}
