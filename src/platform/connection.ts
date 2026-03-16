import { platform } from 'os';
import { Logger } from '../utils/logger.js';
import { PhotoshopDetector } from './detector.js';
import { ScriptExecutor } from './script-executor.js';
import { WindowsExecutor } from './windows-executor.js';
import { MacOSExecutor } from './macos-executor.js';

export interface PhotoshopInfo {
  version: string;
  path: string;
  isRunning: boolean;
  appName?: string;
}

// Linux平台的占位执行器（不支持实际的Photoshop操作）
class LinuxExecutor implements ScriptExecutor {
  private logger: Logger;

  constructor() {
    this.logger = new Logger('LinuxExecutor');
  }

  async isPhotoshopRunning(): Promise<boolean> {
    this.logger.warn('Photoshop is not supported on Linux');
    return false;
  }

  async launchPhotoshop(_path: string): Promise<void> {
    this.logger.warn('Photoshop is not supported on Linux');
    throw new Error('Photoshop is not supported on Linux');
  }

  async execute(_script: string, _timeout?: number): Promise<unknown> {
    this.logger.warn('Photoshop is not supported on Linux');
    throw new Error('Photoshop is not supported on Linux');
  }
}

export class PhotoshopConnection {
  private logger: Logger;
  private detector: PhotoshopDetector;
  private executor: ScriptExecutor;
  private photoshopInfo: PhotoshopInfo | null = null;
  private macosExecutor?: MacOSExecutor;

  constructor() {
    this.logger = new Logger('PhotoshopConnection');
    this.detector = new PhotoshopDetector();

    // Initialize platform-specific executor
    const platformType = platform();
    if (platformType === 'win32') {
      this.executor = new WindowsExecutor();
    } else if (platformType === 'darwin') {
      this.macosExecutor = new MacOSExecutor();
      this.executor = this.macosExecutor;
    } else if (platformType === 'linux') {
      // Linux平台使用占位执行器，让MCP服务器能够启动
      this.logger.warn('Running on Linux platform - Photoshop is not supported');
      this.executor = new LinuxExecutor();
    } else {
      throw new Error(`Unsupported platform: ${platformType}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      this.logger.debug('Pinging Photoshop...');
      
      // Try to detect Photoshop if not already detected
      if (!this.photoshopInfo) {
        this.photoshopInfo = await this.detector.detect();
      }

      // For now, just check if Photoshop is detected
      return this.photoshopInfo !== null;
    } catch (error) {
      this.logger.error('Ping failed:', error);
      return false;
    }
  }

  async getVersion(): Promise<string> {
    try {
      if (!this.photoshopInfo) {
        this.photoshopInfo = await this.detector.detect();
      }

      return this.photoshopInfo?.version || 'Unknown';
    } catch (error) {
      this.logger.error('Failed to get version:', error);
      throw error;
    }
  }

  async executeScript(script: string, timeout?: number): Promise<unknown> {
    try {
      // Ensure Photoshop is detected
      if (!this.photoshopInfo) {
        this.photoshopInfo = await this.detector.detect();
      }

      // Set app name for macOS executor
      if (this.macosExecutor && this.photoshopInfo.appName) {
        this.macosExecutor.setAppName(this.photoshopInfo.appName);
      }

      // Check if Photoshop is running, launch if needed
      const isRunning = await this.executor.isPhotoshopRunning();
      if (!isRunning) {
        this.logger.info('Photoshop not running, launching...');
        await this.executor.launchPhotoshop(this.photoshopInfo.path);
      }

      // Execute the script
      const result = await this.executor.execute(script, timeout);
      return result;
    } catch (error) {
      this.logger.error('Script execution failed:', error);
      throw error;
    }
  }

  getPhotoshopInfo(): PhotoshopInfo | null {
    return this.photoshopInfo;
  }

  async ensurePhotoshopRunning(): Promise<void> {
    if (!this.photoshopInfo) {
      this.photoshopInfo = await this.detector.detect();
    }

    const isRunning = await this.executor.isPhotoshopRunning();
    if (!isRunning) {
      this.logger.info('Launching Photoshop...');
      await this.executor.launchPhotoshop(this.photoshopInfo.path);
    }
  }
}
