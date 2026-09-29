import { Router } from 'express';
import { StorageController } from './storage.controller';
import { authMiddleware } from '../../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware as any);

router.get('/files', StorageController.listFiles as any);
// Streamed upload — accepts any file type/size, name travels in the x-file-name header
router.post('/files/upload', StorageController.uploadFile as any);
// Gemini keyword extraction for resumes
router.post('/files/:fileId/analyze', StorageController.analyzeResume as any);
// Scrapes the job boards for this resume's keywords
router.post('/files/:fileId/jobs', StorageController.searchJobs as any);
// Re-targets the resume's emphasis at one job posting
router.post('/files/:fileId/tailor', StorageController.tailorResume as any);
// Rebuilds the full resume as a new PDF with the tailoring applied
router.post('/files/:fileId/build', StorageController.buildResume as any);
router.get('/files/:fileId/download', StorageController.downloadFile as any);
router.get('/files/:fileId/preview', StorageController.previewFile as any);
router.delete('/files/:fileId', StorageController.deleteFile as any);

export default router;
