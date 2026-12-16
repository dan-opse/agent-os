import Cocoa
import WebKit

let home = URL(string:"http://localhost:47821/")!
class Dashboard: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    let window = NSWindow(contentRect:NSRect(x:0,y:0,width:1150,height:780),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
    let web = WKWebView()
    lazy var ultron = Ultron(web)
    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        func menu(_ name:String, _ commands:[(String,String,String)]) {
            let m = NSMenu(title:name)
            bar.addItem(withTitle:name,action:nil,keyEquivalent:"").submenu=m
            for (label,action,key) in commands {
                m.addItem(withTitle:label,action:NSSelectorFromString(action),keyEquivalent:key)
            }
        }
        menu("Agent OS",[("Hide Agent OS","hide:","h"),("Quit Agent OS","terminate:","q")])
        menu("Edit",[("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")])
        menu("Window",[("Reload","refresh:","r"),("Minimize","performMiniaturize:","m"),("Close","performClose:","w")])
        NSApp.mainMenu=bar
        window.title="Agent OS"
        window.isReleasedWhenClosed=false
        window.contentView=web
        window.center()
        window.setFrameAutosaveName("Dashboard")
        web.configuration.userContentController.add(ultron, name:"ultron")
        web.navigationDelegate=self
        web.uiDelegate=self
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        refresh(nil)
    }
    func applicationDidResignActive(_ notification: Notification) { ultron.cancelVoice() }
    func applicationWillTerminate(_ notification: Notification) { ultron.shutdown() }
    @objc func refresh(_ sender:Any?) { ultron.shutdown(); web.load(URLRequest(url:home)) }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool { true }
    func webView(_ w:WKWebView, decidePolicyFor a:WKNavigationAction, decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        guard let url=a.request.url else {decisionHandler(.cancel);return}
        if url==home { decisionHandler(.allow);return }
        if a.shouldPerformDownload && url.scheme=="blob" {decisionHandler(.download);return}
        if ["https","http","shortcuts","slack","notion","figma","vscode","obsidian","discord"].contains(url.scheme ?? "") {NSWorkspace.shared.open(url)}
        decisionHandler(.cancel)
    }
    func webView(_ w:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload){download.delegate=self}
    func download(_ download:WKDownload, decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping(URL?)->Void){
        let panel=NSSavePanel()
        panel.nameFieldStringValue=suggestedFilename
        panel.beginSheetModal(for:window){result in completionHandler(result == .OK ? panel.url : nil)}
    }
    func webView(_ w:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){
        let dialog=NSAlert()
        dialog.messageText=message
        dialog.addButton(withTitle:"OK")
        dialog.addButton(withTitle:"Cancel")
        dialog.beginSheetModal(for:window){completionHandler($0 == .alertFirstButtonReturn)}
    }
    func webView(_ w:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void){
        let panel=NSOpenPanel()
        panel.allowsMultipleSelection=parameters.allowsMultipleSelection
        panel.beginSheetModal(for:window){result in completionHandler(result == .OK ? panel.urls : nil)}
    }
    func webView(_ w:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if (error as NSError).code == NSURLErrorCannotConnectToHost {
            DispatchQueue.main.asyncAfter(deadline:.now()+2){self.refresh(nil)}
        }
    }
}
let app=NSApplication.shared
let dashboard=Dashboard()
app.delegate=dashboard
app.setActivationPolicy(.regular)
app.run()
