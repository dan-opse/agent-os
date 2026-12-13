import Cocoa
let names=["Original","Saturn","Eclipse","Pearl","Binary"]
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
 grad(tile,[0x34307c,0x4233ac,0x252a34,0xfffefe,0x101944][i],[0x100d2a,0x150e43,0x080a10,0xd4dcec,0x075965][i],245)
 NSColor.white.withAlphaComponent(0.26).setStroke();tile.lineWidth=5;tile.stroke()
 let ctx=NSGraphicsContext.current!.cgContext
 ctx.translateBy(x:512,y:512);ctx.rotate(by:[0.65,0.52,0.77,0.61,0.63][i])
 func oval(_ a:CGFloat,_ b:CGFloat)->NSBezierPath { NSBezierPath(ovalIn:NSRect(x:-a,y:-b,width:2*a,height:2*b)) }
 func band(_ a:CGFloat,_ b:CGFloat,_ t:CGFloat,_ top:Int,_ bottom:Int){
 let p=oval(a,b);p.append(oval(a-t,b-t));p.windingRule = .evenOdd;grad(p,top,bottom)
 }
 switch i {
 case 0:
 band(346,189,65,0xeeeaff,0x8074ff)
 disc(0,0,88,0xffffff);disc(217,146,67,0xb6fefa)
 case 1:
 band(365,153,47,0xbdadff,0x7762ff)
 grad(oval(189,189),0xbdfafa,0x7053ff,235)
 ctx.saveGState();ctx.clip(to:CGRect(x:-390,y:-210,width:780,height:210))
 band(365,153,47,0xffffff,0xd6cfff)
 ctx.restoreGState();disc(284,72,47,0xffffff)
 case 2:
 band(352,211,43,0xffffff,0x9aa6bf)
 disc(0,0,105,0xffffff);disc(-241,-130,67,0xff7541)
 case 3:
 band(355,185,69,0x6963f7,0x1b1867)
 grad(oval(81,81),0x9983ff,0x3426ad)
 disc(247,95,77,0xf3f5ff);disc(247,95,58,0x08b6bb)
 default:
 band(352,181,44,0x8ffffa,0x299ab8)
 ctx.rotate(by:1.57)
 band(328,164,43,0xffffff,0x61dfdd)
 disc(0,0,83,0xffffff);disc(71,265,58,0x9dffdb)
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
let sheet=canvas(1680,650)
grad(box(0,0,1680,650,0),0xf2f2f4,0xe0e1e7)
grad(box(60,42,1560,132,36),0x51525c,0x32343c)
for (i,name) in names.enumerated(){
 let x=CGFloat(216+312*i)
 for (size,y) in [(CGFloat(298),CGFloat(326)),(80,68)]{
 NSGraphicsContext.saveGraphicsState()
 let ctx=NSGraphicsContext.current!.cgContext
 ctx.translateBy(x:x-size/2,y:y);ctx.scaleBy(x:size/1024,y:size/1024);icon(i)
 NSGraphicsContext.restoreGraphicsState()
 }
 let title=(i==0 ? name : "\(i)   \(name)") as NSString
 let a:[NSAttributedString.Key:Any]=[.font:NSFont.systemFont(ofSize:30,weight:.semibold),.foregroundColor:c(0x262730)]
 title.draw(at:NSPoint(x:x-title.size(withAttributes:a).width/2,y:240),withAttributes:a)
}
try save(sheet,"Comparison.png")
