import AppKit
import WebKit
let app=NSApplication.shared
final class Probe:NSObject,WKScriptMessageHandler {
    var layers=Set<Int>()
    func userContentController(_ c:WKUserContentController,didReceive msg:WKScriptMessage){
        guard let d=msg.body as? [String:Any] else{return}
        if d["editorVerified"] as? Bool == true {exit(0)}
        if let e=d["error"] { print(e) }
        if let label=d["label"] as? String,let n=d["canvas"] as? Int,let layer=d["layer"] as? Int,n>0 {
            print(label,layer,n,d["slot"] ?? "",d["target"] ?? "")
            if d["live"] as? Bool==true && !(d["target"] as? String ?? "").isEmpty {layers.insert(layer)}
            if layers==[18,19,20] && !(d["slot"] as? String ?? "").isEmpty {exit(0)}
        }
    }
}
let config=WKWebViewConfiguration()
if #available(macOS 14, *) { config.preferences.inactiveSchedulingPolicy = .none }
config.websiteDataStore = .nonPersistent()
config.userContentController.add(Probe(),name:"mapStatus")
let role=CommandLine.arguments.dropFirst().first
let size=role=="main" ? (1200,800) : role=="phone" ? (390,844) : role=="hud" ? (320,320) : (700,600)
let web=WKWebView(frame:NSRect(x:0,y:0,width:CGFloat(size.0),height:CGFloat(size.1)),configuration:config)
let win=NSWindow(contentRect:web.frame,styleMask:[.borderless],backing:.buffered,defer:false)
win.contentView=web
web.load(URLRequest(url:URL(string:readLine()!)!))
DispatchQueue.main.asyncAfter(deadline:.now()+((["main","hud","phone"].contains(role ?? "")) ? 160 : 16)){exit(1)}
app.run()
