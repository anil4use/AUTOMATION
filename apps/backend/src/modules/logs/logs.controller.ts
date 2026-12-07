import { Request, Response, NextFunction } from 'express';
import { LogsService } from './logs.service';
import { sendResponse } from '../../shared/utils/response';

export class LogsController {
  static getLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const level = req.query.level as string;
      const logs = LogsService.getLogs(level);
      return sendResponse(res, 200, true, logs);
    } catch (err) {
      next(err);
    }
  }
}
