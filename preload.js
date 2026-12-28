const { contextBridge, ipcRenderer } = require('electron');

// 화면이 쓸 수 있는 기능은 이것뿐이다. 화면은 파일에 직접 손대지 못한다.
contextBridge.exposeInMainWorld('gyojeom', {
  setCharacterColor: (color) => ipcRenderer.send('character:color', color),
  listRecent: () => ipcRenderer.invoke('recent:list'),
  createWork: (input) => ipcRenderer.invoke('work:create', input),
  openWork: (filePath) => ipcRenderer.invoke('work:open', filePath),
  getWork: (filePath) => ipcRenderer.invoke('work:get', filePath),
  getCurriculum: (workFile) => ipcRenderer.invoke('curriculum:get', workFile),
  importCurriculum: (workFile) => ipcRenderer.invoke('curriculum:import', workFile),
  uploadEnroll: (filePath) => ipcRenderer.invoke('enroll:upload', filePath),
  uploadPromote: (filePath) => ipcRenderer.invoke('promote:upload', filePath),
  saveSections: (filePath, input) => ipcRenderer.invoke('sections:save', filePath, input),
  placeBlocks: (filePath) => ipcRenderer.invoke('blocks:place', filePath),
  saveGroups: (filePath, input) => ipcRenderer.invoke('groups:save', filePath, input),
  setBlock: (filePath, sectionId, block) => ipcRenderer.invoke('blocks:set', filePath, sectionId, block),
  runAssign: (filePath) => ipcRenderer.invoke('assign:run', filePath),
  exportNeis: (filePath, opts) => ipcRenderer.invoke('export:neis', filePath, opts),
  setConfirmed: (filePath, on) => ipcRenderer.invoke('work:confirm', filePath, on),
  getStudentPlan: (filePath, no) => ipcRenderer.invoke('assign:student', filePath, no),
  moveStudent: (filePath, no, subjectId, sectionId) => ipcRenderer.invoke('assign:move', filePath, no, subjectId, sectionId),
});
