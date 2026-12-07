import { inMemoryLogs } from '../../config/logger';

export class LogsService {
  static getLogs(level?: string) {
    if (level && level !== 'all') {
      return inMemoryLogs.filter((l) => l.level.toLowerCase() === level.toLowerCase());
    }
    return inMemoryLogs;
  }
}
