import Cocoa
import Speech
import AVFoundation
import WebKit

private final class VoiceClip {
    private let lock=NSLock()
    private var pcm=[Float]()
    func append(_ buffer:AVAudioPCMBuffer){
        guard let data=buffer.floatChannelData?[0] else{return}
        lock.lock();defer{lock.unlock()}
        if pcm.count<Int(buffer.format.sampleRate*22) {
            pcm.append(contentsOf:UnsafeBufferPointer(start:data,count:Int(buffer.frameLength)))
        }
    }
    func resampled(rate:Double)->Data? {
        lock.lock();let samples=pcm;lock.unlock()
        guard !samples.isEmpty,rate>0,
            let src=AVAudioFormat(standardFormatWithSampleRate:rate,channels:1),
            let dst=AVAudioFormat(standardFormatWithSampleRate:16000,channels:1),
            let converter=AVAudioConverter(from:src,to:dst),
            let input=AVAudioPCMBuffer(pcmFormat:src,frameCapacity:AVAudioFrameCount(samples.count)),
            let output=AVAudioPCMBuffer(pcmFormat:dst,frameCapacity:AVAudioFrameCount(ceil(Double(samples.count)*16000/rate))+512) else{return nil}
        input.frameLength=input.frameCapacity
        samples.withUnsafeBufferPointer{input.floatChannelData![0].update(from:$0.baseAddress!,count:$0.count)}
        var sent=false
        let result=converter.convert(to:output,error:nil){_,status in
            if sent {status.pointee = .endOfStream;return nil}
            sent=true;status.pointee = .haveData;return input
        }
        guard result != .error,output.frameLength>0 else{return nil}
        return Data(bytes:output.floatChannelData![0],count:4*Int(output.frameLength))
    }
}
private let voiceQueue=DispatchQueue(label:"agentos.voice.verify",qos:.userInitiated)
private func voiceCheck(_ action:String,clip:VoiceClip?=nil,rate:Double=0,done:@escaping(Bool,String)->Void){
    voiceQueue.async {
        let home=FileManager.default.homeDirectoryForCurrentUser
        let proc=Process(),input=Pipe(),output=Pipe()
        proc.executableURL=home.appendingPathComponent("Library/Application Support/AgentOS/voice/bin/python")
        proc.arguments=[home.appendingPathComponent("Local/Projects/AgentOS/voice.py").path,action]
        proc.environment=["HOME":home.path,"PATH":"/usr/bin:/bin","PYTHONNOUSERSITE":"1"]
        proc.standardInput=input;proc.standardOutput=output;proc.standardError=FileHandle.nullDevice
        var ok=false,message="Voice verification unavailable. Check the Agent OS voice installation."
        do{
            let data=clip?.resampled(rate:rate)
            if clip != nil && data==nil {throw CocoaError(.fileReadCorruptFile)}
            try proc.run()
            DispatchQueue.global().asyncAfter(deadline:.now()+15){if proc.isRunning{proc.terminate()}}
            if let data {try? input.fileHandleForWriting.write(contentsOf:data)}
            try? input.fileHandleForWriting.close()
            let text=String(decoding:output.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
            proc.waitUntilExit()
            ok=proc.terminationReason == .exit && proc.terminationStatus==0 && !text.isEmpty
            if !text.isEmpty {message=String(text.prefix(500))}
        }catch{}
        DispatchQueue.main.async{[ok,message] in done(ok,message)}
    }
}

private final class OrbView:NSImageView {
    var restore: (() -> Void)?
    override func acceptsFirstMouse(for event:NSEvent?) -> Bool { true }
    override func mouseDown(with event:NSEvent) {
        guard let window else {return}
        let start = window.frame.origin
        window.performDrag(with:event)
        if hypot(start.x-window.frame.origin.x,start.y-window.frame.origin.y) < 4 { restore?() }
    }
}

final class Ultron: NSObject, WKScriptMessageHandler {
    weak var web:WKWebView?
    private var panel:NSPanel?
    private let speaker=AVSpeechSynthesizer()
    private let orb=OrbView(frame:NSRect(x:0,y:0,width:108,height:108))
    private var engine:AVAudioEngine?
    private var task:SFSpeechRecognitionTask?
    private var request:SFSpeechAudioBufferRecognitionRequest?
    private var recognizer:SFSpeechRecognizer?
    private var token:UUID?
    private var capture:Process?
    private var locked=false
    init(_ view:WKWebView) {
        web=view
        super.init()
        let nc=DistributedNotificationCenter.default()
        nc.addObserver(self,selector:#selector(lock),name:NSNotification.Name("com.apple.screenIsLocked"),object:nil)
        nc.addObserver(self,selector:#selector(unlock),name:NSNotification.Name("com.apple.screenIsUnlocked"),object:nil)
    }
    @objc private func lock(_ n:Notification){locked=true;shutdown()}
    @objc private func unlock(_ n:Notification){locked=false}
    func shutdown(){if let p=vision,p.isRunning{p.terminate()};speaker.stopSpeaking(at:.immediate);cancelVoice();panel?.orderOut(nil);stopRecording()}
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage){
        guard !locked,message.frameInfo.isMainFrame,message.webView===web,web?.url==home,
              message.frameInfo.securityOrigin.host=="localhost",message.frameInfo.securityOrigin.port==47821 else{return}
        if let png=(message.body as? [String:String])?["orb"],png.hasPrefix("data:image/png;base64,"),png.count<6000000,
           let data=Data(base64Encoded:String(png.dropFirst(22))),let img=NSImage(data:data) {
           orb.image=img;return
        }
        if let text=(message.body as? [String:String])?["speech"],text.count<=2000 {
            if speaker.isSpeaking {speaker.stopSpeaking(at:.immediate);return}
            speaker.speak(AVSpeechUtterance(string:text))
            return
        }
        switch message.body as? String {
        case "nvidiaKey": saveKey()
        case "float": toggleOrb()
        case "cancel": cancelVoice()
        case "voiceStatus": voiceCheck("status"){_,msg in self.emit("voiceStatus",msg)}
        case "forget":
            cancelVoice()
            if confirm("Forget your voice?","Your saved voiceprint and enrollment samples will be removed."){
                voiceCheck("forget"){_,msg in self.emit("voiceStatus",msg)}
            }
        case "enroll": start(enrolling:true)
        case "listen": start(enrolling:false)
        case "stop": if let id=token {finish(id)} else {emit("status","Ready")}
        default: break
        }
    }
    private func toggleOrb(){
        if let p=panel,p.isVisible {p.orderOut(nil);return}
        if panel==nil {
            let p=NSPanel(contentRect:orb.frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
            p.level = .floating;p.isOpaque=false;p.backgroundColor = .clear;p.hasShadow=false;p.hidesOnDeactivate=false
            p.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary]
            if let frame=web?.window?.screen?.visibleFrame{p.setFrameOrigin(.init(x:frame.maxX-128,y:frame.minY+32))}
            orb.imageScaling = .scaleProportionallyUpOrDown
            orb.toolTip="Drag to move. Click to return to Agent OS."
            orb.restore={ [weak self] in
                NSApp.activate(ignoringOtherApps:true)
                self?.web?.window?.deminiaturize(nil)
                self?.web?.window?.makeKeyAndOrderFront(nil)
            }
            p.contentView=orb;panel=p
        }
        panel?.orderFrontRegardless()
    }
    private func emit(_ type:String,_ text:String){
        guard web?.url==home, let json=try? JSONSerialization.data(withJSONObject:["type":type,"text":text]),let arg=String(data:json,encoding:.utf8) else{return}
        web?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('ultron-native',{detail:\(arg)}));void 0")
    }
    private func releaseMic(){
        if let e=engine {e.stop();e.inputNode.removeTap(onBus:0)}
        engine=nil;request?.endAudio();request=nil
    }
    func cancelVoice(){
        guard token != nil else{return}
        token=nil;releaseMic();task?.cancel();task=nil;recognizer=nil
        web?.window?.title="Agent OS";emit("status","Ready")
    }
    private func fail(_ message:String){cancelVoice();emit("voiceError",message)}
    // Every tap gets an answer. Questions need a finished enrollment before
    // the microphone opens, so a missing voiceprint never looks like a mic fault.
    private func start(enrolling:Bool){
        guard web?.window?.isKeyWindow==true else{return emit("voiceError","Stage: window focus. Click the Agent OS window, then tap the mic again.")}
        guard capture==nil else{return emit("voiceError","Stage: capture in progress. Finish or cancel the screen capture first.")}
        guard token==nil else{return emit("status","Still processing the last request…")}
        if enrolling {return listen(enrolling:true)}
        emit("status","Checking voice setup…")
        voiceCheck("status"){_,msg in
            guard self.web?.window?.isKeyWindow==true else{return self.emit("voiceError","Stage: window focus. Click the Agent OS window, then tap the mic again.")}
            if msg=="Voice enrolled. Ready." {self.listen()}
            else {self.emit("voiceError","Stage: voice enrollment (\(msg)) Open Voice setup and record three samples, then tap the mic again.")}
        }
    }
    private func finish(_ id:UUID){
        guard token==id,engine != nil else{return}
        releaseMic();emit("status","Transcribing…")
        DispatchQueue.main.asyncAfter(deadline:.now()+5){if self.token==id{self.fail("Stage: transcription. No final transcript arrived. Speak a full sentence and try again.")}}
    }
    private func listen(enrolling:Bool=false){
        speaker.stopSpeaking(at:.immediate)
        cancelVoice()
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized: break
        case .notDetermined:
            emit("status","Waiting for Speech Recognition permission…")
            SFSpeechRecognizer.requestAuthorization{s in DispatchQueue.main.async{self.emit("voiceError",s == .authorized ? "Speech Recognition allowed. Tap the mic again." : "Stage: Speech Recognition permission denied. Allow Agent OS in System Settings › Privacy & Security › Speech Recognition, then reopen the app.")}}
            return
        default: return fail("Stage: Speech Recognition permission is off. Allow Agent OS in System Settings › Privacy & Security › Speech Recognition, then reopen the app.")
        }
        switch AVCaptureDevice.authorizationStatus(for:.audio) {
        case .authorized: break
        case .notDetermined:
            emit("status","Waiting for microphone permission…")
            AVCaptureDevice.requestAccess(for:.audio){ok in DispatchQueue.main.async{self.emit("voiceError",ok ? "Microphone allowed. Tap the mic again." : "Stage: microphone permission denied. Allow Agent OS in System Settings › Privacy & Security › Microphone, then reopen the app.")}}
            return
        default: return fail("Stage: microphone permission is off. Allow Agent OS in System Settings › Privacy & Security › Microphone, then reopen the app.")
        }
        guard let r=SFSpeechRecognizer(locale:Locale(identifier:"en-US")) else{return fail("Stage: speech recognizer. US English recognition is not available on this Mac. Use the text field or Wispr Flow.")}
        guard r.supportsOnDeviceRecognition else{return fail("Stage: on-device speech. Download US English in System Settings › Keyboard › Dictation, then try again.")}
        guard r.isAvailable else{return fail("Stage: speech recognizer busy or unavailable. Wait a moment and tap the mic again.")}
        let id=UUID(),e=AVAudioEngine(),q=SFSpeechAudioBufferRecognitionRequest()
        let node=e.inputNode,f=node.outputFormat(forBus:0)
        guard f.channelCount>0,f.sampleRate>0 else{return fail("Stage: microphone input. No input device found. Check Sound › Input in System Settings.")}
        token=id;engine=e;request=q;recognizer=r
        q.requiresOnDeviceRecognition=true;q.shouldReportPartialResults=false
        let clip=VoiceClip()
        node.installTap(onBus:0,bufferSize:1024,format:f){ buffer,_ in clip.append(buffer);q.append(buffer) }
        do{try e.start()}catch{return fail("Stage: microphone start. Another app may be using it. Close it and tap the mic again.")}
        web?.window?.title="Agent OS · Microphone on";emit("status","Listening…")
        task=r.recognitionTask(with:q){result,error in
            DispatchQueue.main.async{
                guard self.token==id else{return}
                if let result,result.isFinal{
                    let transcript=result.bestTranscription.formattedString
                    self.cancelVoice()
                    self.token=UUID()
                    let active=self.token
                    self.emit("status",enrolling ? "Learning voice…" : "Checking voice…")
                    voiceCheck(enrolling ? "enroll":"verify",clip:clip,rate:f.sampleRate){ok,msg in
                        guard self.token==active,!self.locked else{return}
                        self.cancelVoice()
                        if enrolling {self.emit("voiceStatus",msg);self.emit("status",msg)}
                        else if ok {self.route(transcript)}
                        else {self.emit("voiceError","Stage: voice match. \(msg) Heard: “\(transcript)”. Nothing was sent.")}
                    }
                }else if let error {
                    let code=(error as NSError).code
                    self.fail(code==1110 ? "Stage: transcription. No speech was detected. Speak after Listening appears, then tap the mic to finish." :
                        code==216 || code==209 ? "Stage: transcription was cancelled. Tap the mic again." :
                        "Stage: transcription failed (code \(code)). Check Dictation language is US English, then try again.")
                }
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+20){self.finish(id)}
    }
    private func route(_ text:String){
        let phrase=text.lowercased().split(whereSeparator:{!$0.isLetter}).joined(separator:" ")
        switch phrase {
        case "ultron look at this window","ultron look at my screen","ultron record this window","ultron record my screen","ultron take a photo","ultron use the camera":
            // Capture needs the dashboard in front at the moment of the request.
            guard web?.window?.isKeyWindow==true else{return emit("voiceError","Stage: window focus. Capture requests need Agent OS in front. Heard: “\(text)”. Nothing was captured.")}
            if phrase.hasSuffix("camera")||phrase.hasSuffix("photo") {camera()} else {media(phrase.hasPrefix("ultron record"))}
        default: emit("transcript",text)
        }
    }
    private var stopItem:NSStatusItem?
    private func confirm(_ title:String,_ message:String)->Bool{
        let a=NSAlert()
        a.messageText=title;a.informativeText=message
        a.addButton(withTitle:"Cancel");a.addButton(withTitle:"Continue")
        let start=Date()
        return a.runModal() == .alertSecondButtonReturn && !locked && Date().timeIntervalSince(start)<30
    }
    @objc private func stopRecording(){
        if let p=capture,p.isRunning{p.interrupt()}
    }
    private func media(_ movie:Bool){
        guard capture==nil,confirm(movie ? "Record a selected area for up to 30 seconds?" : "Preview a single window?",
            movie ? "Select the area in macOS. A silent movie will be saved in Movies. Stop from the menu bar. Nothing is uploaded." : "Click one window to see a local preview. Press Escape to cancel. You can review it before choosing whether to share it.") else{return}
        let fm=FileManager.default
        let dir=movie ? fm.urls(for:.moviesDirectory,in:.userDomainMask)[0] : fm.temporaryDirectory
        let url=dir.appendingPathComponent("Ultron-\(UUID().uuidString)."+(movie ? "mov":"png"))
        let p=Process()
        p.executableURL=URL(fileURLWithPath:"/usr/sbin/screencapture")
        p.arguments=(movie ? ["-i","-v","-V30"] : ["-i","-w","-x"])+[url.path]
        p.terminationHandler={proc in DispatchQueue.main.async{
            self.capture=nil
            if let item=self.stopItem { NSStatusBar.system.removeStatusItem(item);self.stopItem=nil }
            defer{if !movie{try? fm.removeItem(at:url)}}
            guard !self.locked,fm.fileExists(atPath:url.path) else{return self.emit("status","Capture cancelled")}
            if movie {self.emit("status","Recording saved in Movies");NSWorkspace.shared.activateFileViewerSelecting([url])}
            else if let data=try? Data(contentsOf:url),let image=NSImage(data:data) {self.preview(image)}
        }}
        do{try p.run()}catch{return fail("Could not open the macOS capture picker.")}
        capture=p
        let item=NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
        item.button?.title=movie ? "● Stop recording" : "Cancel capture"
        item.button?.target=self;item.button?.action=#selector(stopRecording);stopItem=item
        DispatchQueue.main.asyncAfter(deadline:.now()+(movie ? 30 : 15)){if self.capture===p {self.stopRecording()}}
    }
    private func saveKey(){
        guard web?.window?.isKeyWindow==true else{return}
        let alert=NSAlert()
        alert.messageText="NVIDIA API key"
        alert.informativeText="Paste your nvapi- key here. Save stores it in the local AgentOS .env file in plain text, readable only by your Mac account. No request will be sent."
        let field=NSSecureTextField(frame:NSRect(x:0,y:0,width:380,height:26))
        alert.accessoryView=field
        alert.window.initialFirstResponder=field
        alert.addButton(withTitle:"Cancel");alert.addButton(withTitle:"Save")
        guard alert.runModal() == .alertSecondButtonReturn,!locked else{return}
        let key=field.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
        guard key.range(of:"^nvapi-[A-Za-z0-9_-]{15,500}$",options:.regularExpression) != nil else{return emit("error","Check that you pasted the complete NVIDIA API key.")}
        let fm=FileManager.default
        let url=fm.homeDirectoryForCurrentUser.appendingPathComponent("Local/Projects/AgentOS/.env")
        do{
            let exists=fm.fileExists(atPath:url.path)
            if exists,try fm.attributesOfItem(atPath:url.path)[.type] as? FileAttributeType != .typeRegular {throw CocoaError(.fileWriteUnknown)}
            let old=exists ? try String(contentsOf:url,encoding:.utf8) : ""
            let kept=old.components(separatedBy:"\n").filter{$0.range(of:"^\\s*(export\\s+)?NVIDIA_API_KEY\\s*=",options:.regularExpression)==nil}
            let tmp=url.deletingLastPathComponent().appendingPathComponent(".env."+UUID().uuidString)
            defer {try? fm.removeItem(at:tmp)}
            guard fm.createFile(atPath:tmp.path,contents:Data((kept.joined(separator:"\n")+"\nNVIDIA_API_KEY="+key+"\n").utf8),attributes:[.posixPermissions:0o600]) else {throw CocoaError(.fileWriteUnknown)}
            guard rename(tmp.path,url.path)==0 else{throw CocoaError(.fileWriteUnknown)}
            emit("keySaved","NVIDIA key saved")
        }catch{emit("error","Could not save your key. Your existing settings were preserved.")}
    }
    private var vision:Process?
    private func preview(_ image:NSImage){
        let a=NSAlert();a.messageText="Review this image"
        a.informativeText="Discard keeps this local. Analyze sends this single still to ChatGPT via signed-in Codex. Check for sensitive content first. Only proceed if paid extra usage is off."
        let v=NSImageView(frame:NSRect(x:0,y:0,width:520,height:340))
        v.imageScaling = .scaleProportionallyUpOrDown;v.image=image;a.accessoryView=v
        a.addButton(withTitle:"Discard");a.addButton(withTitle:"Analyze with ChatGPT")
        guard a.runModal() == .alertSecondButtonReturn,!locked,vision==nil else{return}
        guard let t=image.tiffRepresentation,let bitmap=NSBitmapImageRep(data:t),let data=bitmap.representation(using:.png,properties:[:]),data.count<=32*1024*1024 else{return emit("error","Select a smaller area.")}
        let proc=Process(),input=Pipe(),out=Pipe()
        let home=FileManager.default.homeDirectoryForCurrentUser
        proc.executableURL=URL(fileURLWithPath:"/opt/homebrew/opt/node@24/bin/node")
        proc.arguments=[home.appendingPathComponent("Local/Projects/AgentOS/providers.mjs").path,"--vision"]
        proc.environment=["HOME":home.path,"PATH":"/usr/bin:/bin"]
        proc.standardInput=input;proc.standardOutput=out;proc.standardError=FileHandle.nullDevice
        do{try proc.run()}catch{return emit("error","Could not start image analysis.")}
        vision=proc
        emit("status","Analyzing one still…")
        DispatchQueue.global().async{
            try? input.fileHandleForWriting.write(contentsOf:data)
            try? input.fileHandleForWriting.close()
            let answer=String(decoding:out.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self)
            proc.waitUntilExit()
            DispatchQueue.main.async{
                self.vision=nil
                guard !self.locked else{return}
                self.emit(proc.terminationStatus==0 ? "vision":"error",proc.terminationStatus==0 ? answer:"Could not analyze the image. Check ChatGPT sign-in and limits.")
            }
        }
    }
    private func camera(){
        guard AVCaptureDevice.authorizationStatus(for:.video) == .authorized else {
            AVCaptureDevice.requestAccess(for:.video){_ in DispatchQueue.main.async{self.emit("status","Check Camera permission and repeat the request.")}}
            return
        }
        guard confirm("Take a single camera photo?","The default camera will capture one local still. You can review it before choosing whether to share it.") else{return}
        let session=AVCaptureSession(),out=AVCaptureVideoDataOutput()
        guard let cam=AVCaptureDevice.default(for:.video),let input=try? AVCaptureDeviceInput(device:cam),session.canAddInput(input),session.canAddOutput(out) else{return fail("Camera unavailable.")}
        session.addInput(input);session.addOutput(out)
        let one=CameraFrame{img in
            if !self.locked,let img {self.preview(img)}else{self.emit("error","Camera unavailable.")}
        }
        out.setSampleBufferDelegate(one,queue:one.queue)
        one.queue.async {
            session.startRunning()
            one.queue.asyncAfter(deadline:.now()+4){one.complete(nil,session)}
        }
        one.session=session
    }
}
private class CameraFrame:NSObject,AVCaptureVideoDataOutputSampleBufferDelegate {
    let queue=DispatchQueue(label:"agentos.camera")
    var session:AVCaptureSession?
    var handler:((NSImage?)->Void)?
    init(_ handler:@escaping(NSImage?)->Void){self.handler=handler}
    func complete(_ image:NSImage?,_ session:AVCaptureSession){
        guard let handler else{return}
        self.handler=nil;session.stopRunning()
        DispatchQueue.main.async{handler(image)}
    }
    func captureOutput(_ output:AVCaptureOutput,didOutput sample:CMSampleBuffer,from connection:AVCaptureConnection){
        guard handler != nil,let session,let frame=CMSampleBufferGetImageBuffer(sample) else{return}
        let ci=CIImage(cvPixelBuffer:frame)
        guard let cg=CIContext().createCGImage(ci,from:ci.extent) else{return}
        complete(NSImage(cgImage:cg,size:.zero),session)
    }
}
