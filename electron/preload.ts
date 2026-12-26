import { contextBridge, ipcRenderer, webUtils } from 'electron';

contextBridge.exposeInMainWorld('desktop', {
  extract: (body: unknown) => ipcRenderer.invoke('extract', body),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setApiKey: (key: string) => ipcRenderer.invoke('api-key:set', key),
  setModel: (model: string) => ipcRenderer.invoke('settings:model', model),
  listModels: () => ipcRenderer.invoke('models:list'),
  openApiKeyPage: () => ipcRenderer.invoke('api-key:page'),
  pickFolder: () => ipcRenderer.invoke('files:pick-folder'),
  pickFiles: () => ipcRenderer.invoke('files:pick'),
  describeDropped: (files: File[]) => ipcRenderer.invoke('files:describe', files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
  readFile: (path: string) => ipcRenderer.invoke('files:read', path),
  loadHistory: () => ipcRenderer.invoke('history:load'),
  saveHistory: (runs: unknown) => ipcRenderer.invoke('history:save', runs),
  saveExcel: (fileName: string, data: Uint8Array) => ipcRenderer.invoke('excel:save', fileName, data),
  pickTemplate: () => ipcRenderer.invoke('template:pick'),
  writeTemplate: (template: unknown, groups: unknown, outputPath: string) => ipcRenderer.invoke('template:write', template, groups, outputPath),
  showInFolder: (path: string) => ipcRenderer.invoke('files:show', path),
});
