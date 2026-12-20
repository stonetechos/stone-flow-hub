/**
 * Zero-dependency ZIP + multi-file extractor for WhatsApp group chat exports.
 * Supports:
 *  - Standard WhatsApp `.zip` export (Store method 0 and Deflate method 8 via native DecompressionStream)
 *  - Multi-file selection (`_chat.txt` + sequential media attachments)
 */

export interface ExtractedAttachment {
  filename: string;
  normalizedName: string;
  mimeType: string;
  blobUrl: string;
  size: number;
}

export interface ExtractedWhatsappBundle {
  chatText: string;
  chatFilename: string;
  attachments: Map<string, ExtractedAttachment>;
}

function guessMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".opus") || lower.endsWith(".ogg") || lower.endsWith(".m4a")) {
    return "audio/ogg";
  }
  return "application/octet-stream";
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Browser does not support DecompressionStream for .zip extraction. Please unzip first and select the .txt + media files together.",
    );
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  void writer.write(copy);
  void writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Parses a ZIP buffer (End of Central Directory -> Central Directory -> Local File Headers)
 * and extracts `_chat.txt` plus all media attachments.
 */
export async function extractWhatsappZip(file: File): Promise<ExtractedWhatsappBundle> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate End of Central Directory signature (0x06054b50) scanning backwards
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid .zip file (End of Central Directory not found).");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  let chatText = "";
  let chatFilename = "";
  const attachments = new Map<string, ExtractedAttachment>();
  const decoder = new TextDecoder("utf-8");

  let cursor = cdOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const rawName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    // Skip directories and macOS resource forks
    if (rawName.endsWith("/") || rawName.startsWith("__MACOSX/")) continue;

    // Read local file header to find exact data start
    if (
      localHeaderOffset + 30 > bytes.length ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      continue;
    }
    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const compressedSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    let fileBytes: Uint8Array;
    if (method === 0) {
      fileBytes = compressedSlice;
    } else if (method === 8) {
      fileBytes = await inflateRaw(compressedSlice);
    } else {
      continue;
    }

    const baseName = rawName.split("/").pop() || rawName;
    const lower = baseName.toLowerCase();

    if (lower.endsWith(".txt") && (!chatText || lower.includes("chat") || lower === "_chat.txt")) {
      chatText = decoder.decode(fileBytes);
      chatFilename = baseName;
    } else if (baseName) {
      const mimeType = guessMimeType(baseName);
      const copy = new Uint8Array(fileBytes.byteLength);
      copy.set(fileBytes);
      const blob = new Blob([copy], { type: mimeType });
      const blobUrl = URL.createObjectURL(blob);
      const att: ExtractedAttachment = {
        filename: baseName,
        normalizedName: lower,
        mimeType,
        blobUrl,
        size: fileBytes.byteLength,
      };
      attachments.set(lower, att);
    }
  }

  if (!chatText) {
    throw new Error("No WhatsApp chat .txt file found inside the .zip archive.");
  }

  return { chatText, chatFilename, attachments };
}

/**
 * Extracts bundle from individually selected files (`.txt` + media attachments).
 */
export async function extractWhatsappFiles(
  files: FileList | File[],
): Promise<ExtractedWhatsappBundle> {
  const list = Array.from(files);
  if (list.length === 1 && list[0].name.toLowerCase().endsWith(".zip")) {
    return extractWhatsappZip(list[0]);
  }

  let chatText = "";
  let chatFilename = "";
  const attachments = new Map<string, ExtractedAttachment>();

  for (const file of list) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".txt") && !chatText) {
      chatText = await file.text();
      chatFilename = file.name;
    } else if (!lower.endsWith(".zip")) {
      const mimeType = file.type || guessMimeType(file.name);
      const blobUrl = URL.createObjectURL(file);
      attachments.set(lower, {
        filename: file.name,
        normalizedName: lower,
        mimeType,
        blobUrl,
        size: file.size,
      });
    }
  }

  if (!chatText) {
    throw new Error("Please include a WhatsApp .txt chat export file or a .zip export.");
  }

  return { chatText, chatFilename, attachments };
}
