import { LocalStorageFileModel } from '@automation/database';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';

// Hard ceiling for a single upload. Streamed to disk, so this is a policy limit, not a memory limit.
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;

const getVaultDirectory = (): string => {
  let rootDir = process.cwd();
  if (rootDir.includes('apps') || rootDir.includes('packages')) {
    rootDir = path.resolve(rootDir, rootDir.endsWith('backend') || rootDir.endsWith('frontend') ? '../..' : '..');
  }
  const dir = path.join(rootDir, 'storage', 'data-vault');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
};

const getMimeType = (fileName: string): string => {
  const ext = path.extname(fileName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.json': 'application/json; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.pdf': 'application/pdf',
    '.md': 'text/markdown; charset=utf-8',
    '.markdown': 'text/markdown; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.zip': 'application/zip',
    '.xml': 'application/xml',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
    '.ico': 'image/x-icon',
    '.avif': 'image/avif',
    '.heic': 'image/heic',
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.m4v': 'video/mp4',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg',
    '.flac': 'audio/flac',
    '.aac': 'audio/aac',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.rtf': 'application/rtf',
  };
  return mimeMap[ext] || 'application/octet-stream';
};

/** Upload categories and what each one accepts. Resumes are PDF/Word only. */
export const UPLOAD_CATEGORIES = {
  general: { label: 'All Docs', extensions: null as string[] | null },
  resume: { label: 'Resume Docs', extensions: ['.pdf', '.doc', '.docx'] },
};

export type UploadCategory = keyof typeof UPLOAD_CATEGORIES;

export class StorageService {
  /** Throws a 415 when the file type is not allowed for the category. */
  static assertAllowed(category: UploadCategory, fileName: string) {
    const allowed = UPLOAD_CATEGORIES[category]?.extensions;
    if (!allowed) return;
    const ext = path.extname(fileName).toLowerCase();
    if (!allowed.includes(ext)) {
      const err: any = new Error(
        `Only ${allowed.join(', ')} files can be uploaded as a resume (received '${ext || 'no extension'}')`
      );
      err.statusCode = 415;
      throw err;
    }
  }

  /**
   * Scan disk storage/data-vault recursively and sync any untracked disk files to MongoDB LocalStorageFileModel
   */
  static async syncDiskVaultFiles(orgId: string = 'default-org') {
    try {
      const vaultDir = getVaultDirectory();
      if (!fs.existsSync(vaultDir)) return;

      const diskFiles: { relPath: string; fullPath: string }[] = [];
      const readDirRecursive = (currentDir: string, relPrefix = '') => {
        const items = fs.readdirSync(currentDir);
        for (const item of items) {
          const fullP = path.join(currentDir, item);
          const relP = relPrefix ? `${relPrefix}/${item}` : item;
          const stat = fs.statSync(fullP);
          if (stat.isDirectory()) {
            readDirRecursive(fullP, relP);
          } else {
            diskFiles.push({ relPath: relP, fullPath: fullP });
          }
        }
      };

      readDirRecursive(vaultDir);

      for (const diskFile of diskFiles) {
        const normalizedRelPath = diskFile.relPath.replace(/\\/g, '/');
        const baseName = path.basename(normalizedRelPath);
        const ext = path.extname(baseName).toLowerCase().replace(/^\./, '') || 'json';
        const stat = fs.statSync(diskFile.fullPath);

        const existing = await LocalStorageFileModel.findOne({
          $or: [
            { fileName: normalizedRelPath },
            { fileName: baseName },
            { storagePath: normalizedRelPath },
          ],
        });

        if (!existing) {
          let content = '';
          if (stat.size < 5 * 1024 * 1024) {
            try {
              content = fs.readFileSync(diskFile.fullPath, 'utf-8');
            } catch {
              content = '[Binary File Buffer]';
            }
          } else {
            content = '[Large File Content Exceeds Preview Limit]';
          }

          await LocalStorageFileModel.create({
            organizationId: orgId,
            fileName: normalizedRelPath,
            format: ext,
            mimeType: getMimeType(baseName),
            sizeBytes: stat.size,
            fileContent: content,
            storagePath: normalizedRelPath,
            version: 'v1.0',
            metadata: { syncedFromDisk: true, subfolder: path.dirname(normalizedRelPath) },
            createdAt: stat.birthtime || stat.mtime,
            updatedAt: stat.mtime,
          });
        } else {
          // Keep existing document's timestamp in sync with disk mtime if disk file was updated
          if (stat.mtime && existing.updatedAt && new Date(stat.mtime).getTime() > new Date(existing.updatedAt).getTime()) {
            existing.updatedAt = stat.mtime;
            existing.sizeBytes = stat.size;
            await existing.save();
          }
        }
      }
    } catch (err) {
      console.error('Failed to auto-sync Data Vault disk files:', err);
    }
  }

  /**
   * Absolute disk path for a vault record, or null when it only lives in MongoDB
   */
  static resolveDiskPath(file: { storagePath?: string; fileName?: string }): string | null {
    const rel = file.storagePath || file.fileName;
    if (!rel) return null;
    const fullPath = path.resolve(getVaultDirectory(), rel);
    if (!fullPath.startsWith(getVaultDirectory())) return null; // no path traversal outside the vault
    return fs.existsSync(fullPath) && fs.statSync(fullPath).isFile() ? fullPath : null;
  }

  /**
   * Persist an uploaded file (any type) to the disk vault + MongoDB index.
   * The payload is streamed straight to disk — never buffered in memory.
   */
  static async saveUploadedFile(
    orgId: string,
    originalName: string,
    source: Buffer | NodeJS.ReadableStream,
    mimeType?: string,
    category: UploadCategory = 'general'
  ) {
    const baseName = path.basename(originalName) || 'upload';
    StorageService.assertAllowed(category, baseName);
    const safeName = baseName.replace(/[^\w.\- ]+/g, '_');
    const relPath = `uploads/${Date.now()}-${safeName}`;
    const fullPath = path.join(getVaultDirectory(), relPath);

    fs.mkdirSync(path.dirname(fullPath), { recursive: true });

    const stream = Buffer.isBuffer(source) ? Readable.from(source) : source;
    let sizeBytes: number;

    try {
      sizeBytes = await new Promise<number>((resolve, reject) => {
        const out = fs.createWriteStream(fullPath);
        let written = 0;

        stream.on('data', (chunk: Buffer) => {
          written += chunk.length;
          if (written > MAX_UPLOAD_BYTES) {
            const err: any = new Error(
              `File exceeds the ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB upload limit`
            );
            err.statusCode = 413;
            (stream as any).destroy?.();
            out.destroy();
            reject(err);
          }
        });

        stream.on('error', reject);
        out.on('error', reject);
        out.on('finish', () => resolve(written));
        stream.pipe(out);
      });
    } catch (err) {
      try {
        fs.unlinkSync(fullPath); // drop the partial write
      } catch {}
      throw err;
    }

    const resolvedMime = mimeType && mimeType !== 'application/octet-stream' ? mimeType : getMimeType(baseName);
    const isText = /^(text\/|application\/(json|xml|javascript|x-ndjson))/.test(resolvedMime);

    return LocalStorageFileModel.create({
      organizationId: orgId,
      fileName: baseName,
      format: path.extname(baseName).toLowerCase().replace(/^\./, '') || 'binary',
      mimeType: resolvedMime,
      sizeBytes,
      // Binary/large payloads stay on disk only — download streams from storagePath
      fileContent:
        isText && sizeBytes < 5 * 1024 * 1024
          ? fs.readFileSync(fullPath, 'utf-8')
          : '[Binary file — use download]',
      storagePath: relPath,
      version: 'v1.0',
      metadata: { source: 'upload', category, originalName, subfolder: 'uploads' },
    });
  }

  /**
   * List saved vault files for organization with format & search filters
   */
  static async listFiles(
    orgId: string,
    options: { search?: string; format?: string; source?: string; category?: string; limit?: number; offset?: number }
  ) {
    await this.syncDiskVaultFiles(orgId);

    const filter: any = { organizationId: orgId };

    if (options.source) {
      filter['metadata.source'] = options.source;
    }

    if (options.category) {
      filter['metadata.category'] = options.category;
    }

    if (options.search) {
      filter.$or = [
        { fileName: { $regex: options.search, $options: 'i' } },
        { format: { $regex: options.search, $options: 'i' } },
        { version: { $regex: options.search, $options: 'i' } },
      ];
    }

    if (options.format && options.format !== 'all') {
      filter.format = options.format;
    }

    const limit = Math.min(options.limit || 50, 100);
    const offset = options.offset || 0;

    const [files, totalCount] = await Promise.all([
      LocalStorageFileModel.find(filter)
        .select('-fileContent') // Exclude heavy raw buffer payload from list view for maximum speed
        .sort({ updatedAt: -1, createdAt: -1, _id: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      LocalStorageFileModel.countDocuments(filter),
    ]);

    // Compute stats
    const statsResult = await LocalStorageFileModel.aggregate([
      { $match: { organizationId: orgId } },
      {
        $group: {
          _id: null,
          totalFiles: { $sum: 1 },
          totalSizeBytes: { $sum: '$sizeBytes' },
          csvCount: { $sum: { $cond: [{ $eq: ['$format', 'csv'] }, 1, 0] } },
          jsonCount: { $sum: { $cond: [{ $eq: ['$format', 'json'] }, 1, 0] } },
          htmlCount: { $sum: { $cond: [{ $eq: ['$format', 'html'] }, 1, 0] } },
          txtCount: { $sum: { $cond: [{ $eq: ['$format', 'txt'] }, 1, 0] } },
        },
      },
    ]);

    const stats = statsResult[0] || {
      totalFiles: 0,
      totalSizeBytes: 0,
      csvCount: 0,
      jsonCount: 0,
      htmlCount: 0,
      txtCount: 0,
    };

    return {
      files,
      totalCount,
      limit,
      offset,
      stats,
    };
  }

  /**
   * Fetch single file by ID for download/preview
   */
  static async getFileById(fileId: string, orgId: string) {
    const file = (await LocalStorageFileModel.findOne({ _id: fileId, organizationId: orgId }).lean()) as any;
    if (!file) {
      throw new Error(`Storage file '${fileId}' not found or access denied.`);
    }

    // If file content is missing in DB but storagePath exists on disk, read it on demand
    if (!file.fileContent && file.storagePath) {
      try {
        const vaultDir = getVaultDirectory();
        const diskPath = path.join(vaultDir, file.storagePath);
        if (fs.existsSync(diskPath)) {
          file.fileContent = fs.readFileSync(diskPath, 'utf-8');
        }
      } catch {}
    }

    return file;
  }

  /**
   * Delete file by ID
   */
  static async deleteFile(fileId: string, orgId: string) {
    const file = await LocalStorageFileModel.findOne({ _id: fileId, organizationId: orgId });
    if (!file) {
      throw new Error(`Storage file '${fileId}' not found.`);
    }

    if (file.storagePath || file.fileName) {
      try {
        const vaultDir = getVaultDirectory();
        const diskPath = path.join(vaultDir, file.storagePath || file.fileName);
        if (fs.existsSync(diskPath)) {
          fs.unlinkSync(diskPath);
        }
      } catch {}
    }

    await LocalStorageFileModel.deleteOne({ _id: fileId });
    return true;
  }
}

