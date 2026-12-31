// Run from macos. Exercise the real sidebar styles in an offline WKWebView.
import AppKit
import WebKit
let app = NSApplication.shared
let root = CommandLine.arguments.dropFirst().first ?? "../app"
let html = try String(contentsOfFile: root + "/index.html", encoding: .utf8)
let aside = html[html.range(of: "<aside id=\"panel\"")!.lowerBound..<html.range(of: "</aside>")!.upperBound]
let css = try String(contentsOfFile: root + "/css/style.css", encoding: .utf8)
let extra = try String(contentsOfFile: "Sources/sidebar.css", encoding: .utf8)
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
let web = WKWebView(frame: NSRect(x:0,y:0,width:1512,height:775), configuration:config)
final class Test: NSObject, WKNavigationDelegate {
    func webView(_ view: WKWebView, didFinish nav: WKNavigation!) {
        view.evaluateJavaScript("""
        (() => {
          const $ = id => document.getElementById(id);
          const rect = el => el.getBoundingClientRect();
          const p = $('panel'), s = $('progressSection'), l = $('progressList');
          l.innerHTML = '<div style="height:430px">世界经验</div>';
          let count = 0;
          for (const tab of ['explore','material']) {
            const pane = $(tab+'Pane');
            $('explorePane').classList.toggle('hidden',tab !== 'explore');
            $('materialPane').classList.toggle('hidden',tab !== 'material');
            const list = pane.querySelector('.catalog-body');
            list.innerHTML = '<div style="height:1400px">任务</div>';
            for (const h of [499, 600, 775, 1080]) {
              p.style.height = h+'px';
              for (const closed of [true,false,true]) {
                s.classList.toggle('collapsed',closed);
                if (rect(list).height < 30 || rect(list).bottom > rect(s).top+1 ||
                    rect(pane.querySelector('.layer-toolbar')).bottom > rect(list).top+1 ||
                    rect(p.querySelector('footer')).bottom > rect(p).bottom+1 ||
                    (closed && rect(l).height) || (!closed && rect(l).height < 32))
                  throw Error([tab,h,closed,rect(list).height,rect(l).height,rect(s).top,rect(list).bottom]);
                if (!closed) {
                  l.scrollTop = 9999;
                  if (rect(l.firstChild).bottom > rect(l).bottom+1) throw Error('cannot reach last row');
                }
                count++;
              }
            }
          }
          return count;
        })()
        """) { value,error in
          if let e = error {print(e as NSError); print((e as NSError).userInfo);exit(1)}
          print("Sidebar checks:",value ?? 0);exit(0)
        }
    }
}
let test = Test()
web.navigationDelegate = test
web.loadHTMLString("<!doctype html><meta charset=utf-8><style>\(css)\n\(CommandLine.arguments.count == 1 ? extra : "")</style>\(aside)", baseURL:nil)
DispatchQueue.main.asyncAfter(deadline:.now()+20){exit(2)}
app.run()
