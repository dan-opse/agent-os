import Cocoa
let dir=URL(fileURLWithPath:"/private/tmp/aos-check/Icon.iconset")
try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
for n in [16,32,128,256,512] {
 for scale in [1,2] {
 let size=n*scale
 let b=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:size,pixelsHigh:size,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
 NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:b)
 let k=CGFloat(size)/1024
 NSGraphicsContext.current!.cgContext.scaleBy(x:k,y:k)
 let tile=NSBezierPath(roundedRect:NSRect(x:92,y:92,width:840,height:840),xRadius:192,yRadius:192)
 NSGradient(starting:NSColor(white:0.23,alpha:1),ending:NSColor(white:0.07,alpha:1))!.draw(in:tile,angle:270)
 let mark=NSBezierPath()
 mark.move(to:NSPoint(x:300,y:295))
 mark.line(to:NSPoint(x:300,y:729))
 mark.line(to:NSPoint(x:505,y:729))
 mark.appendArc(withCenter:NSPoint(x:505,y:512),radius:217,startAngle:90,endAngle:-90,clockwise:true)
 mark.close()
 mark.lineWidth=104
 mark.lineJoinStyle = .round
 NSColor.white.setStroke()
 mark.stroke()
 NSGraphicsContext.current=nil
 try b.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent("icon_\(n)x\(n)"+(scale==2 ? "@2x":"")+".png"))
 }
}
