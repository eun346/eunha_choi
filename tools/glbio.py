import json, struct, numpy as np
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8,5120:np.int8,5122:np.int16}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(path):
    b=open(path,'rb').read()
    L,_=struct.unpack('<II',b[12:20]); js=json.loads(b[20:20+L])
    off=20+L; BL,_=struct.unpack('<II',b[off:off+8]); bin_=b[off+8:off+8+BL]
    def acc(i):
        a=js['accessors'][i]; v=js['bufferViews'][a['bufferView']]
        dt=CT[a['componentType']]; n=NC[a['type']]
        start=v.get('byteOffset',0)+a.get('byteOffset',0)
        stride=v.get('byteStride',0); item=np.dtype(dt).itemsize*n
        if stride and stride!=item:
            raw=np.frombuffer(bin_,np.uint8,a['count']*stride,start).reshape(a['count'],stride)[:,:item]
            arr=np.frombuffer(raw.tobytes(),dt).reshape(a['count'],n)
        else:
            arr=np.frombuffer(bin_,dt,a['count']*n,start).reshape(a['count'],n)
        return arr.copy()
    return js,acc
def trs(n):
    M=np.eye(4)
    if 'matrix' in n: return np.array(n['matrix']).reshape(4,4).T
    t=n.get('translation',[0,0,0]); r=n.get('rotation',[0,0,0,1]); s=n.get('scale',[1,1,1])
    x,y,z,w=r
    R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    M[:3,:3]=R*np.array(s); M[:3,3]=t; return M
