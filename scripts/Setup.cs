using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media.Imaging;
using Microsoft.Win32;

class Setup {
    static Stream Resource(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }
    static BitmapImage Art(string name) {
        var image = new BitmapImage();
        using (var stream = Resource(name+".png")) {
            image.BeginInit();
            image.CacheOption = BitmapCacheOption.OnLoad;
            image.StreamSource = stream;
            image.EndInit();
        }
        return image;
    }
    [STAThread]
    static int Main(string[] args) {
        if (args.Length != 2) return 2;
        Window win;
        using (var stream = Resource("Setup.xaml")) win=(Window)XamlReader.Load(stream);
        Func<string,object> find=win.FindName;
        var pose=(Image)find("Pose");
        pose.Source=Art("hello");
        ((Image)find("Logo")).Source=Art("logo");
        ((TextBlock)find("Version")).Text="Windows   ·   v"+args[1];
        var desktop=(CheckBox)find("Desktop");
        var files=(CheckBox)find("Files");
        const string key=@"HKEY_CURRENT_USER\Software\Gyojeom\Setup";
        desktop.IsChecked=Registry.GetValue(key,"Desktop","0") as string=="1";
        files.IsChecked=(Registry.GetValue(key,"Files","1") as string)!="0";
        var heading=(TextBlock)find("Heading");
        var description=(TextBlock)find("Description");
        var install=(Button)find("Install");
        var cancel=(Button)find("Cancel");
        var dismiss=(Button)find("Dismiss");
        bool busy=false, done=false;
        int result=1;
        win.MouseLeftButtonDown+=(s,e)=>{if(e.ButtonState==MouseButtonState.Pressed)win.DragMove();};
        win.Closing+=(s,e)=>e.Cancel=busy;
        win.KeyDown+=(s,e)=>{if(e.Key==Key.Escape&&!busy)win.Close();};
        cancel.Click+=(s,e)=>win.Close();
        dismiss.Click+=(s,e)=>win.Close();
        install.Click+=async (s,e)=>{
            if(busy)return;
            if(done){
                try {
                    Process.Start(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        "Programs","Gyojeom","app-"+args[1],"Gyojeom.exe"));
                    win.Close();
                } catch(Exception){description.Text="시작 메뉴에서 교점을 열어 주세요.";}
                return;
            }
            busy=true;
            ((StackPanel)find("Options")).Visibility=Visibility.Collapsed;
            var progress=(ProgressBar)find("Progress");
            progress.Visibility=Visibility.Visible;
            cancel.Visibility=install.Visibility=dismiss.Visibility=Visibility.Hidden;
            heading.Text="교점을 설치하고 있어요";
            description.Text="프로그램 파일을 복사하고 있습니다. 잠시 기다려 주세요.";
            pose.Source=Art("arrange");
            string options="/S /DESKTOP="+(desktop.IsChecked==true?"1":"0")+" /FILES="+(files.IsChecked==true?"1":"0");
            try {
                result=await System.Threading.Tasks.Task.Run(()=>{
                    using(var process=Process.Start(new ProcessStartInfo(args[0],options){UseShellExecute=false})){
                        process.WaitForExit();
                        return process.ExitCode;
                    }
                });
            } catch(Exception){result=2;}
            busy=false;
            done=result==0;
            progress.Visibility=Visibility.Collapsed;
            cancel.Visibility=install.Visibility=dismiss.Visibility=Visibility.Visible;
            pose.Source=Art(done?"complete":"inspect");
            heading.Text=done?"교점 설치를 마쳤어요":"교점을 설치하지 못했어요";
            description.Text=done?"시작 메뉴에서 언제든지 교점을 열 수 있어요.":"열려 있는 교점 창을 닫고 디스크 여유 공간과 설치 권한을 확인한 뒤 다시 시도해 주세요.";
            cancel.Content="닫기";
            install.Content=done?"교점 시작하기":"다시 시도";
        };
        win.ShowDialog();
        return result;
    }
}
