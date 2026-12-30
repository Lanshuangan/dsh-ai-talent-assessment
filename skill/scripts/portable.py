"""Portable fallback backend. Standard input contains layout primitives only."""
import io
import base64
import json
import os
import sys
import subprocess
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont

def find_font():
    root = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    regular = [str(root/"msyh.ttc"), "/System/Library/Fonts/PingFang.ttc",
               "/System/Library/Fonts/Hiragino Sans GB.ttc", "/Library/Fonts/Arial Unicode.ttf",
               "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
               "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]
    for f in regular:
        if Path(f).is_file():
            return f
    try:
        f = subprocess.check_output(["fc-match","-f","%{file}","sans:lang=zh-cn"],timeout=3).decode()
        if Path(f).is_file() and any(x in f.lower() for x in ["cjk","sourcehan","wqy","droid","simhei","pingfang","msyh"]):
            return f
    except (OSError,subprocess.SubprocessError):
        pass
    raise RuntimeError("CJK_FONT_MISSING")

main = find_font()
scale = 1.5
def px(x):
    return round(x*scale)

@lru_cache(None)
def font(size,bold,latin):
    alt=main.replace("msyh.ttc","msyhbd.ttc").replace("-Regular.","-Bold.")
    file=alt if bold and Path(alt).is_file() else main
    index=2 if "NotoSansCJK" in file else 0
    return ImageFont.truetype(file,px(size),index=index), bool(bold and file==main)

page=json.loads(sys.stdin.buffer.read().decode("utf-8-sig"))
image=Image.new("RGB",(px(page["w"]),px(page["h"])),"white")
if page.get("sky"):
    with Image.open(io.BytesIO(base64.b64decode(page["sky"]))) as cover:
        image.paste(cover,(0,0))
draw=ImageDraw.Draw(image)
for op,col,x,y,*args in page["ops"]:
    x,y=px(x),px(y)
    if op=="text":
        size,bold,align,content,latin=args
        f,stroke=font(size,bold,latin)
        # Match the visual centre of CJK capitals across font families.
        box=draw.textbbox((0,0),content,font=f)
        xx=x-[0,(box[2]-box[0])/2,box[2]-box[0]][align]
        draw.text((xx-box[0],y-(box[3]+box[1])/2),content,font=f,fill=col,
                  stroke_width=(max(1,px(size/38)) if stroke else 0),stroke_fill=col)
    elif op=="line":
        draw.line((x,y,px(args[0]),px(args[1])),fill=col,width=max(1,px(args[2])))
    elif op=="poly":
        draw.polygon([x,y]+[px(t) for t in args],fill=col)
    else:
        fn=draw.rectangle if op=="rect" else draw.ellipse
        fn((x,y,x+px(args[0]),y+px(args[1])),fill=col)
buf=io.BytesIO()
image.save(buf,format="PNG")
sys.stdout.buffer.write(buf.getvalue())
