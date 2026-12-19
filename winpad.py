"""Optional Windows controls limited to pointer, media and presentation keys."""
import ctypes
u=ctypes.windll.user32
def act(d):
    k=d['key']
    if k=='move':
        x,y=(max(-200,min(200,int(d[a]))) for a in ('x','y'))
        u.mouse_event(1,x,y,0,0)
    elif k in ('click','right'):
        down,up=(2,4) if k=='click' else (8,16)
        for f in (down,up):u.mouse_event(f,0,0,0,0)
    elif k in ('up','down'):u.mouse_event(2048,0,0,120 if k=='up' else -120,0)
    else:
        key={'next':34,'prev':33,'play':179,'vol+':175,'vol-':174,'mute':173,'track':176,'back':177}[k]
        for f in (0,2):u.keybd_event(key,0,f,0)
