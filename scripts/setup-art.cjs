// Rasterize the bundled vector illustrations for WPF at 3x.
const {app, BrowserWindow} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
app.setPath('userData',path.join(process.argv[2],'profile'));
app.whenReady().then(async()=>{
  const win = new BrowserWindow({show:false,webPreferences:{sandbox:true}});
  await win.loadURL('about:blank');
  for (const name of ['hello','complete','arrange','inspect','logo']) {
    const uri='data:image/svg+xml;base64,'+fs.readFileSync('website/assets/'+name+'.svg').toString('base64');
    const png=await win.webContents.executeJavaScript(`(async()=>{
      const img=new Image(); img.src="${uri}"; await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=600; canvas.height=${name==='logo'?128:504};
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL().split(',')[1];
    })()`);
    fs.writeFileSync(path.join(process.argv[2],name+'.png'),Buffer.from(png,'base64'));
  }
  app.quit();
}).catch(e=>{console.error(e);app.exit(1)});
