import exifr from "exifr";
import crypto from "crypto";

export async function extractMetadata(buffer) {
  try {
    const metadata = await exifr.parse(buffer, {
      gps: true,
      tiff: true,
      exif: true,
      ifd0: true
    });

    if (!metadata) {
      return {
        metadataAvailable: false,
        gpsAvailable: false
      };
    }

    return {
      metadataAvailable: true,

      dateTaken:
        metadata.DateTimeOriginal ||
        metadata.CreateDate ||
        null,

      latitude:
        metadata.latitude || null,

      longitude:
        metadata.longitude || null,

      cameraMake:
        metadata.Make || null,

      cameraModel:
        metadata.Model || null,

      width:
        metadata.ImageWidth ||
        metadata.ExifImageWidth ||
        null,

      height:
        metadata.ImageHeight ||
        metadata.ExifImageHeight ||
        null,

      orientation:
        metadata.Orientation || null,

      gpsAvailable:
        metadata.latitude != null &&
        metadata.longitude != null
    };

  } catch (error) {

    console.error(
      "Metadata extraction failed:",
      error.message
    );

    return {
      metadataAvailable: false,
      gpsAvailable: false
    };
  }
}


export function generateSHA256(buffer) {

  return crypto
    .createHash("sha256")
    .update(buffer)
    .digest("hex");

}