const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const w = require('./lib/work');

// 자동 확인(scripts/check-s1.mjs)이 실제 최근 작업 목록을 건드리지 않도록 저장 위치를 바꿀 수 있게 한다.
if (process.env.GYOJEOM_USER_DATA) app.setPath('userData', process.env.GYOJEOM_USER_DATA);

const recentPath = () => path.join(app.getPath('userData'), 'recent.json');

function toItem(filePath) {
  try {
    const work = w.readWork(filePath);
    return { filePath, title: w.workTitle(work), work };
  } catch {
    return null;
  }
}

ipcMain.handle('recent:list', () => w.loadRecent(recentPath()).map(toItem).filter(Boolean));

ipcMain.handle('work:create', async (event, input) => {
  const error = w.validateWork(input);
  if (error) return { error };

  const win = BrowserWindow.fromWebContents(event.sender);
  const pick = await dialog.showOpenDialog(win, {
    title: '작업 파일을 저장할 폴더 고르기',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (pick.canceled || !pick.filePaths[0]) return { canceled: true };

  const folder = pick.filePaths[0];
  const target = path.join(folder, w.workFileName(input));
  if (fs.existsSync(target)) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['덮어쓰기', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: `${path.basename(target)} 파일이 이미 있어요. 덮어쓸까요?`,
      detail: '덮어쓰면 그 작업에 저장된 내용이 모두 사라져요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }

  const { filePath, work } = w.createWorkFile(folder, input);
  w.addRecent(recentPath(), filePath);
  return { filePath, title: w.workTitle(work), work };
});

ipcMain.handle('work:open', (event, filePath) => {
  const item = toItem(filePath);
  if (!item) return { error: '작업 파일을 열 수 없어요. 옮겨졌거나 지워졌을 수 있어요.' };
  w.addRecent(recentPath(), filePath);
  return item;
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 720,
    title: '교점',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
