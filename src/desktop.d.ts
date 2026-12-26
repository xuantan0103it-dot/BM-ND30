import type { HistoryRun, SourceFile, TemplateChoice, TemplateGroup, TemplateInfo } from './types';

type SaveResult = { saved: boolean; filePath?: string; error?: string };

declare global {
  interface Window {
    desktop: {
      extract(body: unknown): Promise<{ status: number; body: any }>;
      getSettings(): Promise<{ hasKey: boolean; model: string }>;
      setApiKey(key: string): Promise<void>;
      setModel(model: string): Promise<void>;
      listModels(): Promise<{ models?: { id: string; label: string }[]; error?: string }>;
      openApiKeyPage(): Promise<void>;
      pickFolder(): Promise<SourceFile[] | null>;
      pickFiles(): Promise<SourceFile[] | null>;
      describeDropped(files: File[]): Promise<SourceFile[]>;
      readFile(path: string): Promise<Uint8Array<ArrayBuffer>>;
      loadHistory(): Promise<HistoryRun[]>;
      saveHistory(runs: HistoryRun[]): Promise<void>;
      saveExcel(fileName: string, data: Uint8Array): Promise<SaveResult>;
      pickTemplate(): Promise<{ info?: TemplateInfo; error?: string } | null>;
      writeTemplate(template: TemplateChoice, groups: TemplateGroup[], outputPath: string): Promise<SaveResult>;
      showInFolder(path: string): Promise<void>;
    };
  }
}
