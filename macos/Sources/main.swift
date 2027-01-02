import AppKit
import UniformTypeIdentifiers
import WebKit
import Carbon.HIToolbox
import CoreImage

let defaults = UserDefaults.standard
let origin = "http://127.0.0.1:18766"
let title = "王国地图"
let root = Bundle.main.bundleURL.deletingLastPathComponent()
let resources = Bundle.main.resourceURL!
final class Panel: NSPanel {
    override var canBecomeKey: Bool { false }
}
final class Controller: NSObject, NSWindowDelegate, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    let window = NSWindow(contentRect: NSRect(x:0,y:0,width:1240,height:790),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
    let panel = Panel(contentRect: NSRect(x:80,y:100,width:340,height:340),styleMask:[.titled,.nonactivatingPanel,.resizable,.closable,.utilityWindow],backing:.buffered,defer:false)
    let status=NSTextField(labelWithString:"正在载入离线地图…")
    let server=Process(), input=Pipe(), output=Pipe()
    var main:WKWebView!, mini:WKWebView?
    var line=Data(), quitting=false
    var link="" { didSet { updateSyncActivity() } }
    private var syncActivity: NSObjectProtocol?
    private func updateSyncActivity() {
        let needed = !link.isEmpty && sync && !quitting
        if needed && syncActivity == nil {
            syncActivity = ProcessInfo.processInfo.beginActivity(
                options: .userInitiatedAllowingIdleSystemSleep,
                reason: "同步当前游戏的存档进度到已配对的手机")
        } else if !needed, let token = syncActivity {
            ProcessInfo.processInfo.endActivity(token)
            syncActivity = nil
        }
    }
    var launchButton:NSButton!
    var syncButton:NSButton!, shareButton:NSButton!
    var hotkeys=[EventHotKeyRef]()
    var menuItems=[String:NSMenuItem]()
    var syncKey:String {edition==3 ? "autoSyncQuest" : "autoSync"}
    var sync:Bool { defaults.bool(forKey:syncKey) }
    let questStore=WKWebsiteDataStore(forIdentifier:UUID(uuidString:"FE79102D-4BF1-47C5-A33C-0D45E13C73D8")!)
    let toolbarRow=NSStackView()
    var reopenMini=false
    func message(_ heading:String,_ body:String) {
        let a=NSAlert();a.messageText=heading;a.informativeText=body;a.runModal()
    }
    func makeWeb(_ hud:Bool=false)->WKWebView {
        let c=WKWebViewConfiguration()
        if edition==3 {c.websiteDataStore=questStore}
        c.preferences.isElementFullscreenEnabled=true
        c.preferences.javaScriptCanOpenWindowsAutomatically=false
        if !hud {c.userContentController.add(self,name:"mapStatus")}
        let web=WKWebView(frame:.zero,configuration:c)
        web.navigationDelegate=self;web.uiDelegate=self
        web.underPageBackgroundColor=NSColor(calibratedRed:0.07,green:0.12,blue:0.13,alpha:1)
        web.allowsMagnification=false
        return web
    }
    func menu(_ bar:NSMenu,_ name:String)->NSMenu {
        let m=NSMenu(title:name),item=NSMenuItem()
        item.submenu=m; bar.addItem(item);return m
    }
    @discardableResult func add(_ m:NSMenu,_ label:String,_ action:Selector,_ key:String="",_ mods:NSEvent.ModifierFlags = [.command])->NSMenuItem {
        let item=m.addItem(withTitle:label,action:action,keyEquivalent:key)
        item.keyEquivalentModifierMask=mods;item.target=self;menuItems[label]=item;return item
    }
    func setupMenu(){
        let bar=NSMenu(),app=menu(bar,title)
        add(app,"使用说明",#selector(help))
        add(app,"退出王国地图",#selector(quit),"q")
        let edit=menu(bar,"编辑")
        for (label,key,sel) in [("撤销","z","undo:"),("剪切","x","cut:"),("复制","c","copy:"),("粘贴","v","paste:"),("全选","a","selectAll:")] {
            edit.addItem(withTitle:label,action:Selector(sel),keyEquivalent:key)
        }
        let m=menu(bar,"地图")
        add(m,"显示主地图",#selector(showMain),"1")
        add(m,"选择本地游戏 App…",#selector(chooseGame),"o")
        add(m,"启动联动游戏",#selector(play),"g")
        add(m,"重新构建当前联动入口",#selector(rebuildGame))
        add(m,"跟随林克",#selector(follow),"f")
        add(m,"同步最新存档",#selector(toggleSync))
        add(m,"存档修改器…",#selector(openSaveEditor))
        add(m,"手机镜像",#selector(share))
        add(m,"重新载入",#selector(reload),"r")
        let h=menu(bar,"小地图")
        add(h,"显示或隐藏小地图   ⌥⌘M",#selector(toggleHUD))
        add(h,"鼠标穿透   ⌥⌘L",#selector(lock))
        for (label,tag) in [("放大",40),("缩小",-40),("提高不透明度",1),("降低不透明度",-1)] {
            add(h,label,#selector(adjust(_:))).tag=tag
        }
        add(h,"恢复初始位置",#selector(resetPanel))
        let w=menu(bar,"窗口")
        w.addItem(withTitle:"最小化",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        w.addItem(withTitle:"关闭",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        NSApp.windowsMenu=w; NSApp.mainMenu=bar
    }
    func button(_ name:String,_ icon:String,_ action:Selector)->NSButton {
        let b=NSButton(title:name,target:self,action:action)
        b.image=NSImage(systemSymbolName:icon,accessibilityDescription:name)
        b.imagePosition = .imageLeading;b.bezelStyle = .rounded;b.controlSize = .regular
        return b
    }
    func applicationDidFinishLaunching(_ n:Notification) {
        setupMenu()
        NSApp.appearance=NSAppearance(named:.darkAqua)
        window.title="王国地图   ·   Tears of the Kingdom"
        window.minSize=NSSize(width:900,height:575);window.center()
        window.setFrameAutosaveName("MainMap");window.isReleasedWhenClosed=false
        window.tabbingMode = .disallowed
        main=makeWeb()
        let base=NSView()
        window.contentView=base
        let row=toolbarRow
        row.orientation = .horizontal;row.spacing=10
        gamePicker.addItems(withTitles:["Switch 1","Switch 2","第二探索"])
        gamePicker.menu?.addItem(.separator())
        gamePicker.addItem(withTitle:"选择本地 App…")
        gamePicker.target=self
        gamePicker.action=#selector(pickEdition)
        refreshPicker()
        row.addArrangedSubview(gamePicker)
        status.font = .monospacedDigitSystemFont(ofSize:12,weight:.medium)
        status.lineBreakMode = .byTruncatingTail
        status.setContentCompressionResistancePriority(.defaultLow,for:.horizontal)
        status.setContentHuggingPriority(.defaultLow,for:.horizontal)
        row.addArrangedSubview(status)
        syncButton=button("存档同步","externaldrive",#selector(toggleSync))
        shareButton=button("手机镜像","iphone",#selector(share))
        launchButton=button("联动启动","play.fill",#selector(play))
        for b in [launchButton!, button("跟随","location.fill",#selector(follow)),syncButton!,button("小地图","pip",#selector(toggleHUD)),shareButton!,button("","questionmark.circle",#selector(help))] { row.addArrangedSubview(b) }
        for v:NSView in [row,main!] {base.addSubview(v);v.translatesAutoresizingMaskIntoConstraints=false}
        NSLayoutConstraint.activate([row.leadingAnchor.constraint(equalTo:base.leadingAnchor,constant:12), row.trailingAnchor.constraint(equalTo:base.trailingAnchor,constant:-12),row.topAnchor.constraint(equalTo:base.topAnchor),row.heightAnchor.constraint(equalToConstant:44),main.topAnchor.constraint(equalTo:row.bottomAnchor),main.bottomAnchor.constraint(equalTo:base.bottomAnchor),main.leadingAnchor.constraint(equalTo:base.leadingAnchor),main.trailingAnchor.constraint(equalTo:base.trailingAnchor)])
        panel.delegate=self; panel.title="海拉鲁   ·   ⌥⌘M"; panel.level = .floating
        panel.isFloatingPanel=true;panel.hidesOnDeactivate=false;panel.isReleasedWhenClosed=false
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        panel.minSize=NSSize(width:215,height:236)
        panel.contentAspectRatio=NSSize(width:1,height:1)
        panel.alphaValue=defaults.object(forKey:"opacity") as? CGFloat ?? 0.95
        resetPanel(); panel.setFrameAutosaveName("MiniMap")
        applyLock()
        showMain(); registerKeys()
        start()
    }
    func start(){
        let python=["/opt/homebrew/bin/python3.14","/opt/homebrew/bin/python3","/usr/local/bin/python3","/usr/bin/python3"].first { FileManager.default.isExecutableFile(atPath:$0) }
        guard let python else { message("缺少 Python 3","请安装 Python 3.10 或更高版本。");return }
        server.executableURL=URL(fileURLWithPath:python)
        server.arguments=["-I","-B","-u",resources.appendingPathComponent("service.py").path]
        server.standardInput=input;server.standardOutput=output
        output.fileHandleForReading.readabilityHandler={ [weak self] file in
            let data=file.availableData
            if data.isEmpty {file.readabilityHandler=nil;return}
            DispatchQueue.main.async {self?.receive(data)}
        }
        server.terminationHandler={_ in DispatchQueue.main.async {
            self.link=""
            if !self.quitting {self.message("地图服务已退出","请确认端口 18766 未被占用，再重新打开应用。")}
        }}
        do {try server.run()} catch {message("无法运行本机服务",error.localizedDescription)}
    }
    func send(_ command:String){
        if server.isRunning {try? input.fileHandleForWriting.write(contentsOf:Data((command+"\n").utf8))}
    }
    func receive(_ data:Data){
        line.append(data)
        while let end=line.firstIndex(of:10) {
            let raw=line.prefix(upTo:end);line.removeSubrange(...end)
            guard let d=try? JSONDecoder().decode([String:String].self,from:Data(raw)) else {continue}
            if let request=d["writeRequest"], let slot=d["slot"], let selected=d["edition"] {
                var approved=false
                if gameRunning {
                    message("无法写回","请先保存并退出游戏，再重新读取最新存档。")
                } else if selected==String(edition) && sync {
                    let alert=NSAlert()
                    alert.messageText="写回 "+editionName(edition)+" 的 "+slot+"？"
                    alert.informativeText="将覆盖该槽位的 progress.sav。原文件会先备份到 ~/Library/Application Support/TOTKMapMac/SaveBackups。"
                    alert.addButton(withTitle:"取消")
                    alert.addButton(withTitle:"备份并写回")
                    approved = alert.runModal() == .alertSecondButtonReturn && !gameRunning
                }
                send((approved ? "approve " : "cancel ")+request)
                continue
            }
            if d["url"] != nil {send("edition \(edition)")}
            if d["selected"]==String(edition),let address=d["pair"],let url=URL(string:address) {
                syncUI()
                main.load(URLRequest(url:url))
            }
            if let address=d["link"] { link=address; shareButton.title="共享中"; showQR() }
            if let slot=d["slot"],slot.isEmpty {message("未找到有效存档","请先在所选版本保存一次。应用只读取当前 profile 下的进度文件。")}
            if d["error"] != nil {message("无法开启镜像","请检查局域网地址与网络权限。")}
        }
    }
    func applicationShouldHandleReopen(_ app:NSApplication,hasVisibleWindows:Bool)->Bool {showMain();return true}
    func applicationWillTerminate(_ n:Notification){quitting=true;updateSyncActivity();send("stop");try? input.fileHandleForWriting.close(); for h in hotkeys {UnregisterEventHotKey(h)}}
    @objc func quit(){NSApp.terminate(nil)}
    @objc func showMain(){window.makeKeyAndOrderFront(nil);NSApp.activate(ignoringOtherApps:true)}
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        if webView===main && reopenMini {reopenMini=false;if !panel.isVisible {toggleHUD()}}
    }
    @objc func openSaveEditor(){
        showMain()
        if main.url?.path == "/save-edit/editor.html" {return}
        if !sync {toggleSync()}
        guard sync else {return}
        main.load(URLRequest(url:URL(string:origin+"/save-edit/editor.html?from=navi")!))
    }
    @objc func reload(){ main.load(URLRequest(url:URL(string:origin+"/")!)) }
    @objc func follow(){main.evaluateJavaScript("window.LIVENAV?.toggleFollow()")}
    @objc func help(){
        message("王国地图  ·  使用说明","地图可离线浏览。左上角切换 Switch 1 / Switch 2 / 第二探索。第二探索使用独立存档和地图标记。也可按 ⌘O 选择本地游戏 App。点击「联动启动」时自动检查并适配 MNG 构建。已匹配可直接启动，待适配会在本机编译，不兼容需更换游戏版本。进入可操作场景后点击「跟随」。选择地图标记即可设置导航目标。\n\n「存档同步」在后台读取最新 progress.sav，游戏全屏或地图最小化时也会更新手机进度。可随时关闭。退出游戏后，在「地图」菜单打开「存档修改器…」，核对版本和槽位后可备份并写回。\n\n⌥⌘M 显示或隐藏小地图，⌥⌘L 切换鼠标穿透。拖动标题栏调整位置，拖动边缘缩放，菜单可调透明度。\n\n「手机镜像」仅在可信局域网使用，关闭共享或退出应用后失效。⌘Q 退出。\n\n地图及数据来自 yalincc/totkmap，本地适配版。")
    }
    func syncUI(){
        syncButton.title=sync ? "同步中" : "存档同步"
        menuItems["同步最新存档"]?.state=sync ? .on : .off
        send(sync ? "sync" : "nosync")
        updateSyncActivity()
    }
    @objc func toggleSync(){
        if !sync {
            let a=NSAlert();a.messageText="同步 \(editionName(edition))最新进度？"
            a.informativeText="仅读取 MNG 当前 profile 的最新 progress.sav，自动更新地图上的收集进度和勾选状态。手机镜像开启时，已配对设备会收到完成进度。不会写入或发送原始存档。"
            a.addButton(withTitle:"开启同步");a.addButton(withTitle:"取消")
            if a.runModal() != .alertFirstButtonReturn {return}
        }
        defaults.set(!sync,forKey:syncKey);syncUI()
        if !sync {syncButton.title="存档同步"}
    }
    let gamePicker=NSPopUpButton(frame:.zero,pullsDown:false)
    var edition:Int { [1,2,3].contains(defaults.integer(forKey:"gameEdition")) ? defaults.integer(forKey:"gameEdition") : 2 }
    func editionName(_ n:Int)->String {n==3 ? "第二探索" : "Switch "+String(n)}
    func gameURL(_ n:Int)->URL {
        let fallback=n==1 ? root.deletingLastPathComponent().appendingPathComponent("王国之泪Switch1版本/app/Tears of the Kingdom.app") : root.appendingPathComponent(n==3 ? "王国之泪_第二探索.app" : "Tears of the Kingdom NS2.app")
        if let saved=defaults.url(forKey:"gameURL\(n)"),identify(saved)==n {return saved}
        let registry=FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/MacNativeGames/Builder/known-apps.json")
        var candidates=[fallback]
        if let data=try? Data(contentsOf:registry),
           let apps=try? JSONDecoder().decode([String:[String]].self,from:data)["apps"] {
            candidates += apps.map{URL(fileURLWithPath:$0)}
        }
        func modified(_ u:URL)->Date {
            (try? u.appendingPathComponent("Contents/Info.plist").resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate) ?? .distantPast
        }
        return candidates.filter{identify($0)==n}.max{modified($0)<modified($1)} ?? fallback
    }
    func bridgeURL(_ n:Int)->URL {
        root.appendingPathComponent("macos/out/"+(n==1 ? "联动启动NS1.app" : n==3 ? "联动启动第二探索.app" : "联动启动.app"))
    }
    func identify(_ url:URL)->Int? {
        guard let info=NSDictionary(contentsOf:url.appendingPathComponent("Contents/Info.plist")),
              let id=info["CFBundleIdentifier"] as? String,
              let n=["org.macnativegames.totk":1,"org.macnativegames.totk2":2,"org.macnativegames.totk2.secondquest":3][id],
              let exe=info["CFBundleExecutable"] as? String,exe==(n==1 ? "TOTK" : "TOTK2"),
              FileManager.default.isExecutableFile(atPath:url.appendingPathComponent("Contents/MacOS/"+exe).path)
        else {return nil}
        return n
    }
    enum Match {case ready, rebuild, blocked}
    func compatibility(_ game:URL,_ n:Int)->Match {
        guard identify(game)==n,
              let info=NSDictionary(contentsOf:game.appendingPathComponent("Contents/Info.plist")),
              let version=info["CFBundleShortVersionString"] as? String, version=="1.4.3",
              let hash=info["MNGSourceCommit"] as? String,!hash.isEmpty else {return .blocked}
        guard let bridge=NSDictionary(contentsOf:bridgeURL(n).appendingPathComponent("Contents/Info.plist")),
              hash==bridge["MapBaseCommit"] as? String,version==bridge["CFBundleShortVersionString"] as? String
        else {return .rebuild}
        return .ready
    }
    func refreshPicker(){
        gamePicker.selectItem(at:edition-1)
        for n in 1...3 {
            let url=gameURL(n)
            let state=compatibility(url,n)
            let label=state == .ready ? "已匹配" : state == .rebuild ? "待适配" : (identify(url)==nil ? "未选择" : "不兼容")
            let info=NSDictionary(contentsOf:url.appendingPathComponent("Contents/Info.plist"))
            let hash=info?["MNGSourceCommit"] as? String ?? ""
            let version=info?["CFBundleShortVersionString"] as? String ?? ""
            let hint="\(editionName(n))  \(version)  \(hash)  ·  \(label)\n\(url.path)"
            gamePicker.item(at:n-1)?.title="\(editionName(n)) · \(label)"
            gamePicker.item(at:n-1)?.toolTip=hint
            if n==edition {gamePicker.toolTip=hint}
        }
    }
    var gameRunning:Bool {
        ["org.macnativegames.totk","org.macnativegames.totk2","local.zhuzaiou.kingdommap.game","local.zhuzaiou.kingdommap.game.ns1","org.macnativegames.totk2.secondquest","local.zhuzaiou.kingdommap.game.secondquest"].contains {
            !NSRunningApplication.runningApplications(withBundleIdentifier:$0).isEmpty
        }
    }
    func selectGame(_ url:URL){
        guard !preparing else {return}
        guard !gameRunning else {message("游戏正在运行","请先保存并退出游戏，再切换联动版本。");return}
        guard let n=identify(url) else {
            message("未匹配到联动入口","请选取 MNG 生成的《王国之泪》App。支持 Switch 1、Switch 2 和第二探索 的 1.4.3 版。")
            return
        }
        defaults.set(url,forKey:"gameURL\(n)")
        let changed=n != edition
        defaults.set(n,forKey:"gameEdition")
        refreshPicker()
        if changed {
            if panel.isVisible {toggleHUD();reopenMini=true}
            send("unshare");link="";shareButton.title="手机镜像"
            main.stopLoading()
            main.configuration.userContentController.removeScriptMessageHandler(forName:"mapStatus")
            main.removeFromSuperview()
            main=makeWeb()
            let base=window.contentView!
            base.addSubview(main)
            main.translatesAutoresizingMaskIntoConstraints=false
            NSLayoutConstraint.activate([main.topAnchor.constraint(equalTo:toolbarRow.bottomAnchor),main.bottomAnchor.constraint(equalTo:base.bottomAnchor),main.leadingAnchor.constraint(equalTo:base.leadingAnchor),main.trailingAnchor.constraint(equalTo:base.trailingAnchor)])
            status.stringValue="正在切换到"+editionName(n)
            send("edition \(n)")
        }
    }
    @objc func chooseGame(){
        guard !preparing else {return}
        let dialog=NSOpenPanel()
        dialog.title="选择本地《王国之泪》App"
        dialog.prompt="选择"
        dialog.allowedContentTypes=[.applicationBundle]
        dialog.directoryURL=gameURL(edition).deletingLastPathComponent()
        if dialog.runModal() == .OK,let url=dialog.url {selectGame(url)}
    }
    @objc func pickEdition(){
        let i=gamePicker.indexOfSelectedItem
        refreshPicker()
        if (0...2).contains(i) {
            let url=gameURL(i+1)
            if FileManager.default.fileExists(atPath:url.path) {selectGame(url)} else {chooseGame()}
        } else {chooseGame()}
    }
    var preparing=false
    func applicationDidBecomeActive(_ notification:Notification){
        if gamePicker.numberOfItems>0 && !preparing {refreshPicker()}
    }
    @objc func play(){prepareGame(launch:true)}
    @objc func rebuildGame(){prepareGame(launch:false)}
    func prepareGame(launch:Bool){
        guard !preparing else {return}
        refreshPicker()
        let n=edition,original=gameURL(edition)
        guard identify(original)==n else {chooseGame();return}
        guard !gameRunning else {message("游戏正在运行","请先保存并退出当前游戏，再使用联动启动。");return}
        let name=editionName(n)
        let state=compatibility(original,n)
        guard state != .blocked else {
            message("游戏版本需要适配","目前支持 MNG 生成的 Switch 1、Switch 2 和第二探索 版 1.4.3，需包含构建号。请按 ⌘O 选择匹配的 App。")
            return
        }
        guard let python=server.executableURL else {message("缺少 Python","请安装 Python 3.10 或更高版本。");return}
        let task=Process(), pipe=Pipe()
        task.executableURL=python
        task.arguments=["-B","-E","-s",root.appendingPathComponent("macos/bridge_manager.py").path,String(n),original.path]+(launch ? [] : ["--force"])
        task.standardOutput=pipe
        task.standardError=pipe
        preparing=true
        gamePicker.isEnabled=false
        launchButton.isEnabled=false
        launchButton.title=state == .ready && launch ? "检查中…" : "适配中…"
        status.stringValue="正在检查 \(name) 联动入口，必要时会自动重新编译…"
        status.textColor = .systemOrange
        DispatchQueue.global(qos:.userInitiated).async {
            let result:String
            do {
                try task.run()
                let data=pipe.fileHandleForReading.readDataToEndOfFile()
                task.waitUntilExit()
                let detail=String(decoding:data.suffix(900),as:UTF8.self)
                    .trimmingCharacters(in:.whitespacesAndNewlines)
                result=task.terminationStatus==0 ? "" : (detail.isEmpty ? "构建程序异常退出。" : detail)
            } catch {result=error.localizedDescription}
            DispatchQueue.main.async {
                self.preparing=false
                self.gamePicker.isEnabled=true
                self.launchButton.isEnabled=true
                self.launchButton.title="联动启动"
                self.refreshPicker()
                guard !self.quitting else {return}
                guard result.isEmpty else {
                    let alert=NSAlert()
                    alert.messageText="\(name) 联动检查失败"
                    alert.informativeText=result+"\n未启动游戏。旧入口和游戏存档已保留。"
                    alert.addButton(withTitle:"关闭")
                    alert.addButton(withTitle:"查看日志")
                    if alert.runModal() == .alertSecondButtonReturn {
                        NSWorkspace.shared.open(root.appendingPathComponent("macos/out/bridge-\(n).log"))
                    }
                    return
                }
                guard self.edition==n,self.gameURL(n)==original,self.compatibility(original,n) == .ready else {
                    self.message("游戏已变化","请重新点击联动启动。");return
                }
                guard launch else {self.message("联动入口已重建","\(name) 签名和游戏资源检查通过。");return}
                guard !self.gameRunning else {self.message("游戏已在运行","本次未重复启动。");return}
                let conf=NSWorkspace.OpenConfiguration()
                conf.activates=true
                conf.environment=["KINGDOM_GAME_APP":original.path]
                NSWorkspace.shared.openApplication(at:self.bridgeURL(n),configuration:conf){_,e in
                    if let e {DispatchQueue.main.async {self.message("启动失败",e.localizedDescription)}}
                }
            }
        }
    }
    func windowWillClose(_ notification:Notification){
        if notification.object as? NSWindow === panel {mini?.stopLoading();panel.contentView=nil;mini=nil}
    }
    @objc func toggleHUD(){
        if panel.isVisible {panel.orderOut(nil);mini?.loadHTMLString("",baseURL:nil);panel.contentView=nil;mini=nil;return}
        mini=makeWeb(true);panel.contentView=mini
        mini?.load(URLRequest(url:URL(string:origin+"/?hud=1&follow=1")!))
        panel.orderFrontRegardless()
    }
    @objc func resetPanel(){
        let r=window.screen?.visibleFrame ?? NSScreen.main!.visibleFrame
        panel.setFrame(NSRect(x:r.maxX-364,y:r.minY+24,width:340,height:360),display:true)
    }
    @objc func lock(){defaults.set(!panel.ignoresMouseEvents,forKey:"pass");applyLock()}
    func applyLock(){
        panel.ignoresMouseEvents=defaults.bool(forKey:"pass")
        menuItems["鼠标穿透   ⌥⌘L"]?.state=panel.ignoresMouseEvents ? .on : .off
        panel.title=panel.ignoresMouseEvents ? "已穿透   ·   ⌥⌘L 解锁" : "海拉鲁   ·   ⌥⌘M"
    }
    @objc func adjust(_ sender:NSMenuItem){
        if !panel.isVisible {toggleHUD()}
        if abs(sender.tag)==1 {
            panel.alphaValue=max(0.25,min(1,panel.alphaValue+CGFloat(sender.tag)*0.1))
            defaults.set(Double(panel.alphaValue),forKey:"opacity")
        } else {
            let s=min(720,max(215,panel.frame.width+CGFloat(sender.tag)))
            panel.setContentSize(NSSize(width:s,height:s))
        }
    }
    func registerKeys(){
        var spec=EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(),{_,event,context in
            guard let context else {return noErr}
            var id=EventHotKeyID()
            GetEventParameter(event,EventParamName(kEventParamDirectObject),EventParamType(typeEventHotKeyID),nil,MemoryLayout<EventHotKeyID>.size,nil,&id)
            let c=Unmanaged<Controller>.fromOpaque(context).takeUnretainedValue()
            if id.id==1 {c.toggleHUD()} else {c.lock()}
            return noErr
        },1,&spec,Unmanaged.passUnretained(self).toOpaque(),nil)
        for (i,key) in [kVK_ANSI_M,kVK_ANSI_L].enumerated(){
            var ref:EventHotKeyRef?
            if RegisterEventHotKey(UInt32(key),UInt32(cmdKey|optionKey),EventHotKeyID(signature:0x544b4d50,id:UInt32(i+1)),GetApplicationEventTarget(),0,&ref)==noErr, let ref {hotkeys.append(ref)}
        }
    }
    @objc func share(){
        if !link.isEmpty {showQR();return}
        var ptr:UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ptr)==0,let ptr else {return}
        defer{freeifaddrs(ptr)}
        var ips=[String]()
        for cur in sequence(first:ptr,next:{$0.pointee.ifa_next}) {
            guard String(cString:cur.pointee.ifa_name).hasPrefix("en"),let a=cur.pointee.ifa_addr, a.pointee.sa_family==AF_INET else {continue}
            var buf=[CChar](repeating:0,count:Int(NI_MAXHOST))
            if getnameinfo(a,socklen_t(a.pointee.sa_len),&buf,socklen_t(buf.count),nil,0,NI_NUMERICHOST)==0 {ips.append(String(cString:buf))}
        }
        guard !ips.isEmpty else {message("没有局域网地址","请连接 Wi-Fi 或有线网络。");return}
        let a=NSAlert();a.messageText="允许手机同步地图并控制导航？";a.informativeText="仅在信任的网络开启。局域网使用 HTTP，拥有配对链接的设备可查看位置、设置或取消 Mac 导航。声之记忆、普通魔像和怪物营地的手动标记会双向同步，取消标记也会同步。开启存档同步后，还会共享存档进度。"
        let popup=NSPopUpButton(frame:NSRect(x:0,y:0,width:260,height:28));popup.addItems(withTitles:ips);a.accessoryView=popup
        a.addButton(withTitle:"开启共享");a.addButton(withTitle:"取消")
        if a.runModal() == .alertFirstButtonReturn {send("share "+popup.titleOfSelectedItem!)}
    }
    func showQR(){
        let a=NSAlert();a.messageText="同一网络下扫码打开地图";a.informativeText="手机与 Mac 可互设或取消导航，并双向同步声之记忆、普通魔像和怪物营地的手动标记。打开「存档同步」可同步存档进度，不会发送原始存档。"
        let qr=CIFilter(name:"CIQRCodeGenerator")!
        qr.setValue(Data(link.utf8),forKey:"inputMessage")
        let img=qr.outputImage!.transformed(by:CGAffineTransform(scaleX:6,y:6))
        let v=NSImageView(frame:NSRect(x:0,y:0,width:280,height:280))
        v.wantsLayer=true;v.layer?.backgroundColor=NSColor.white.cgColor
        v.image=NSImage(cgImage:CIContext().createCGImage(img,from:img.extent)!,size:NSSize(width:240,height:240))
        a.accessoryView=v;a.addButton(withTitle:"保持共享");a.addButton(withTitle:"复制链接");a.addButton(withTitle:"停止共享")
        switch a.runModal(){
        case .alertSecondButtonReturn:NSPasteboard.general.clearContents();NSPasteboard.general.setString(link,forType:.string)
        case .alertThirdButtonReturn:send("unshare");link="";shareButton.title="手机镜像"
        default:break
        }
    }
    func userContentController(_ c:WKUserContentController,didReceive msg:WKScriptMessage){
        guard let d=msg.body as? [String:Any] else{return}
        if let error=d["error"] as? String { NSLog("Map JS %@",error);return }
        if preparing {return}
        status.stringValue=[d["label"] as? String,d["target"] as? String].compactMap{$0}.filter{!$0.isEmpty}.joined(separator:"    ")
        status.textColor=(d["live"] as? Bool)==true ? .systemMint : .secondaryLabelColor
        if sync,let slot=d["slot"] as? String,!slot.isEmpty {syncButton.title="已同步 "+slot.suffix(2)}
    }
    func webView(_ w:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let u=action.request.url else {decisionHandler(.cancel);return}
        if u.absoluteString.hasPrefix(origin+"/") || u.absoluteString=="about:blank" {
            if action.targetFrame==nil {w.load(action.request);decisionHandler(.cancel)} else {decisionHandler(.allow)}
        } else {
            if action.navigationType == .linkActivated && u.scheme=="https" {NSWorkspace.shared.open(u)}
            decisionHandler(.cancel)
        }
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void){
        let p=NSOpenPanel();p.allowsMultipleSelection=parameters.allowsMultipleSelection
        p.begin {result in completionHandler(result == .OK ? p.urls : nil)}
    }
    func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage text:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void){
        message(title,text);completionHandler()
    }
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage text:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){
        let a=NSAlert();a.messageText=text;a.addButton(withTitle:"确定");a.addButton(withTitle:"取消");completionHandler(a.runModal() == .alertFirstButtonReturn)
    }
}
let app=NSApplication.shared, delegate=Controller()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
