from PIL import Image, ImageDraw
from pathlib import Path
root = Path(__file__).resolve().parents[1]
for size, name in [(192,'icon-192.png'),(512,'icon-512.png'),(180,'apple-touch-icon.png')]:
    im=Image.new('RGB',(size,size),'#245d50'); d=ImageDraw.Draw(im)
    a,b=size*.24,size*.76
    d.rounded_rectangle((a-10,a-10,b+10,b+10),radius=size*.045,fill='#e7c58d')
    for i in range(5):
        p=a+(b-a)*i/4
        d.line((p,a,p,b),fill='#937449',width=max(1,size//180))
        d.line((a,p,b,p),fill='#937449',width=max(1,size//180))
    r=size*.09
    for x,y,c in [(a+(b-a)*.25,a+(b-a)*.25,'#202c24'),(a+(b-a)*.75,a+(b-a)*.75,'#fffef3')]:
        d.ellipse((x-r+1,y-r+3,x+r+1,y+r+3),fill='#a38860')
        d.ellipse((x-r,y-r,x+r,y+r),fill=c)
        d.ellipse((x-r*.5,y-r*.6,x-r*.15,y-r*.3),fill='#647066' if c=='#202c24' else '#ffffff')
    im.save(root/name)
print('Created 192, 512 and Apple 180px icons')
