"""Measure browser segmentation on 24-bit BMP files exported with sips."""
import struct,sys
for path in sys.argv[1:]:
 b=open(path,'rb').read()
 offset=struct.unpack_from('<I',b,10)[0]
 w,h=struct.unpack_from('<ii',b,18); h=abs(h)
 stride=(w*3+3)&~3
 scores=[0.0]*w
 for x in range(2,w-2):
  for y in range(0,h,2):
   i=offset+y*stride+x*3
   scores[x]+=abs(sum(b[i+k]*v-b[i-3+k]*v for k,v in enumerate((.114,.587,.299))))
 minimum=max(12,round(w/90)); avg=sum(scores)/w
 ranked=sorted((x for x in range(minimum,w-minimum) if scores[x]>=scores[x-1] and scores[x]>=scores[x+1]),key=lambda x:-scores[x])
 selected=[0,w]
 for x in ranked:
  if scores[x]<avg*1.35 or len(selected)>=81: break
  if all(abs(x-y)>=minimum for y in selected):selected.append(x)
 print(path,'segments',len(selected)-1)
