import { Response, NextFunction } from 'express';
import { StorageService, UPLOAD_CATEGORIES, UploadCategory } from './storage.service';
import { AppError } from '../../shared/errors/app.error';
import { AuthenticatedRequest } from '../../shared/types/common.types';
import { sendResponse } from '../../shared/utils/response';

function loadResumeService(modulePath: string) {
  let resolved: string;
  try {
    resolved = require.resolve(modulePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'MODULE_NOT_FOUND') {
      throw new AppError('This résumé feature is unavailable in this installation.', 503);
    }
    throw error;
  }
  return require(resolved);
}

export class StorageController {
  static async listFiles(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgId = req.user?.organizationId || 'default-org';
      const search = req.query.search as string;
      const format = req.query.format as string;
      const source = req.query.source as string;
      const category = req.query.category as string;
      const limit = Number(req.query.limit) || 50;
      const offset = Number(req.query.offset) || 0;

      const data = await StorageService.listFiles(orgId, { search, format, source, category, limit, offset });
      return sendResponse(res, 200, true, data);
    } catch (err) {
      next(err);
    }
  }

  static async uploadFile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgId = req.user?.organizationId || 'default-org';
      const rawName = (req.headers['x-file-name'] as string) || (req.query.fileName as string);

      if (!rawName) {
        return sendResponse(res, 400, false, null, 'Missing file name (x-file-name header)');
      }

      let fileName = rawName;
      try {
        fileName = decodeURIComponent(rawName);
      } catch {}

      const requested = (req.headers['x-file-category'] as string) || 'general';
      if (!(requested in UPLOAD_CATEGORIES)) {
        return sendResponse(res, 400, false, null, `Unknown upload category '${requested}'`);
      }
      const category = requested as UploadCategory;

      // Reject a disallowed type before a single byte is written to disk
      try {
        StorageService.assertAllowed(category, fileName);
      } catch (typeErr: any) {
        req.resume(); // drain the body so the client sees the response instead of a reset
        return sendResponse(res, typeErr.statusCode || 415, false, null, typeErr.message);
      }

      // req is the untouched request stream — express.json() skips octet-stream bodies
      const saved = await StorageService.saveUploadedFile(
        orgId,
        fileName,
        req,
        (req.headers['x-file-type'] as string) || undefined,
        category
      );

      if (!saved.sizeBytes) {
        await StorageService.deleteFile(String(saved._id), orgId);
        return sendResponse(res, 400, false, null, 'Empty upload body');
      }

      return sendResponse(res, 201, true, saved, 'File uploaded to Data Vault');
    } catch (err) {
      next(err);
    }
  }

  static async analyzeResume(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgId = req.user?.organizationId || 'default-org';
      const { ResumeAnalyzerService } = loadResumeService('./resume-analyzer.service');
      const analysis = await ResumeAnalyzerService.analyze(req.params.fileId, orgId);
      return sendResponse(res, 200, true, analysis, 'Resume keywords extracted');
    } catch (err) {
      next(err);
    }
  }

  static async searchJobs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgId = req.user?.organizationId || 'default-org';
      const { query, location, platforms } = req.body || {};

      const requested: string[] | undefined = Array.isArray(platforms) && platforms.length ? platforms : undefined;
      const { JobScraperService, SUPPORTED_PLATFORMS } = loadResumeService('./job-scraper.service');
      const unknown = (requested || []).filter((p) => !SUPPORTED_PLATFORMS.includes(p));
      if (unknown.length) {
        return sendResponse(res, 400, false, null, `Unsupported platform(s): ${unknown.join(', ')}`);
      }

      const result = await JobScraperService.searchForResume(req.params.fileId, orgId, {
        query: typeof query === 'string' && query.trim() ? query.trim() : undefined,
        location: typeof location === 'string' ? location.trim() : undefined,
        platforms: requested,
      });
      return sendResponse(res, 200, true, result, 'Job search complete');
    } catch (err) {
      next(err);
    }
  }

  static async tailorResume(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgId = req.user?.organizationId || 'default-org';
      const job = req.body?.job;

      if (!job || typeof job !== 'object' || !job.title) {
        return sendResponse(res, 400, false, null, 'A job with at least a title is required');
      }

      const { ResumeTailorService } = loadResumeService('./resume-tailor.service');
      const tailored = await ResumeTailorService.tailor(req.params.fileId, orgId, {
        platform: String(job.platform || 'manual'),
        title: String(job.title),
        company: String(job.company || ''),
        location: String(job.location || ''),
        salary: job.salary ? String(job.salary) : undefined,
        experience: job.experience ? String(job.experience) : undefined,
        url: String(job.url || ''),
      });
      return sendResponse(res, 200, true, tailored, 'Resume tailored to this job');
    } catch (err) {
      next(err);
    }
  }

  static async buildResume(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const orgId = req.user?.organizationId || 'default-org';
      const job = req.body?.job;

      if (!job || typeof job !== 'object' || !job.title) {
        return sendResponse(res, 400, false, null, 'A job with at least a title is required');
      }

      const { ResumeBuilderService } = loadResumeService('./resume-builder.service');
      const built = await ResumeBuilderService.build(req.params.fileId, orgId, {
        platform: String(job.platform || 'manual'),
        title: String(job.title),
        company: String(job.company || ''),
        location: String(job.location || ''),
        salary: job.salary ? String(job.salary) : undefined,
        experience: job.experience ? String(job.experience) : undefined,
        url: String(job.url || ''),
      });
      return sendResponse(res, 201, true, built, 'New resume PDF generated');
    } catch (err) {
      next(err);
    }
  }

  static async downloadFile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { fileId } = req.params;
      const orgId = req.user?.organizationId || 'default-org';
      const file = await StorageService.getFileById(fileId, orgId);

      const fileName = file.fileName || `document_${fileId}.${file.format || 'txt'}`;
      const mimeType = file.mimeType || 'application/octet-stream';

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);

      // Disk is the source of truth when present — keeps binary files byte-exact
      const diskPath = StorageService.resolveDiskPath(file);
      if (diskPath) {
        return res.status(200).sendFile(diskPath);
      }

      const content = file.fileContent || '';
      res.setHeader('Content-Length', Buffer.byteLength(content, 'utf8'));
      return res.status(200).send(content);
    } catch (err) {
      next(err);
    }
  }

  static async previewFile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { fileId } = req.params;
      const orgId = req.user?.organizationId || 'default-org';
      const file = await StorageService.getFileById(fileId, orgId);
      return sendResponse(res, 200, true, file);
    } catch (err) {
      next(err);
    }
  }

  static async deleteFile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { fileId } = req.params;
      const orgId = req.user?.organizationId || 'default-org';
      await StorageService.deleteFile(fileId, orgId);
      return sendResponse(res, 200, true, null, 'File deleted from Data Vault');
    } catch (err) {
      next(err);
    }
  }
}
