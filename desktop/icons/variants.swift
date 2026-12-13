import Cocoa
let names=["Apex","Queue","Orbit","Fold"]
func c(_ h:Int)->NSColor { NSColor(srgbRed:CGFloat(h>>16)/255,green:CGFloat((h>>8)&255)/255,blue:CGFloat(h&255)/255,alpha:1) }
func canvas(_ w:Int,_ h:Int)->NSBitmapImageRep {
 let b=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:h,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
 NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:b)
 return b
}
func save(_ b:NSBitmapImageRep,_ path:String)throws{
 NSGraphicsContext.current=nil
 try b.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:path))
}
func grad(_ p:NSBezierPath,_ top:Int,_ bottom:Int,_ angle:CGFloat=270){
 NSGradient(starting:c(top),ending:c(bottom))!.draw(in:p,angle:angle)
}
func box(_ x:CGFloat,_ y:CGFloat,_ w:CGFloat,_ h:CGFloat,_ r:CGFloat)->NSBezierPath{
 NSBezierPath(roundedRect:NSRect(x:x,y:y,width:w,height:h),xRadius:r,yRadius:r)
}
func disc(_ x:CGFloat,_ y:CGFloat,_ r:CGFloat,_ color:Int){
 c(color).setFill();NSBezierPath(ovalIn:NSRect(x:x-r,y:y-r,width:r*2,height:r*2)).fill()
}
func poly(_ coords:[CGFloat])->NSBezierPath{
 let p=NSBezierPath()
 p.move(to:NSPoint(x:coords[0],y:coords[1]))
 for i in stride(from:2,to:coords.count,by:2){p.line(to:NSPoint(x:coords[i],y:coords[i+1]))}
 p.close();return p
}
func icon(_ i:Int){
 let tile=box(92,92,840,840,196)
 grad(tile,[0x36373b,0xfffef9,0x34307c,0xff9753][i],[0x101114,0xe7e5dd,0x100d2a,0xe44121][i],245)
 NSColor.white.withAlphaComponent(0.26).setStroke();tile.lineWidth=5;tile.stroke()
 switch i {
 case 0:
 grad(poly([211,276,450,750,574,750,813,276,677,276,512,612,347,276]),0xffffff,0xd9d9dd)
 disc(512,337,68,0xff7842)
 case 1:
 for j in 0...2 {
 let y=CGFloat(665-211*j)
 let color=[0x17654c,0x4e9480,0x89baa2][j]
 c(color).setFill();box(271,y,[494,385,275][j],116,58).fill()
 }
 disc(329,723,31,0xfffdf4)
 case 2:
 let ctx=NSGraphicsContext.current!.cgContext
 ctx.translateBy(x:512,y:512);ctx.rotate(by:0.65)
 let ring=NSBezierPath(ovalIn:NSRect(x:-346,y:-189,width:692,height:378))
 ring.appendOval(in:NSRect(x:-281,y:-124,width:562,height:248));ring.windingRule = .evenOdd
 grad(ring,0xeeeaff,0x8074ff)
 disc(0,0,88,0xffffff);disc(217,146,67,0xb6fefa)
 default:
 grad(poly([239,294,458,720,584,720,368,294]),0xfffef6,0xffc18f)
 grad(poly([458,720,584,720,798,294,667,294]),0xffe9cd,0xfffbef)
 grad(poly([368,294,512,433,596,294]),0xfffaf0,0xffb582)
 }
}
for (i,name) in names.enumerated(){
 let dir="/private/tmp/aos-check/\(name).iconset"
 try FileManager.default.createDirectory(atPath:dir,withIntermediateDirectories:true)
 for n in [16,32,128,256,512] {for s in [1,2] {
 let w=n*s,b=canvas(w,w),k=CGFloat(w)/1024
 NSGraphicsContext.current!.cgContext.scaleBy(x:k,y:k);icon(i)
 try save(b,dir+"/icon_\(n)x\(n)"+(s==2 ? "@2x":"")+".png")
 if w==1024 {try save(b,name+".png")}
 }}
}
let sheet=canvas(1440,650)
grad(box(0,0,1440,650,0),0xf2f2f4,0xe0e1e7)
grad(box(60,42,1320,132,36),0x51525c,0x32343c)
for (i,name) in names.enumerated(){
 let x=CGFloat(225+330*i)
 for (size,y) in [(CGFloat(298),CGFloat(326)),(80,68)]{
 NSGraphicsContext.saveGraphicsState()
 let ctx=NSGraphicsContext.current!.cgContext
 ctx.translateBy(x:x-size/2,y:y);ctx.scaleBy(x:size/1024,y:size/1024);icon(i)
 NSGraphicsContext.restoreGraphicsState()
 }
 let title="\(i+1)   \(name)" as NSString
 let a:[NSAttributedString.Key:Any]=[.font:NSFont.systemFont(ofSize:30,weight:.semibold),.foregroundColor:c(0x262730)]
 title.draw(at:NSPoint(x:x-title.size(withAttributes:a).width/2,y:240),withAttributes:a)
}
try save(sheet,"Comparison.png")
