import pathlib, tempfile, shutil, subprocess, os
roots=[pathlib.Path.cwd(),pathlib.Path.home()/'Vision/Issue One Personal']
for root in roots:
 print('\nWORKSPACE',root,flush=True)
 with tempfile.TemporaryDirectory() as d:
  d=pathlib.Path(d)
  for folder in ['js','tests']:
   shutil.copytree(root/folder,d/folder,ignore=shutil.ignore_patterns('*.backup*'))
  for pattern in ['*.css','index.html','sw.js','*.webmanifest','*.cbz']:
   for f in root.glob(pattern): shutil.copy2(f,d/f.name)
  for f in sorted((d/'js').glob('*.js'))+[d/'sw.js']:
   r=subprocess.run(['node','--check',str(f)],capture_output=True,text=True)
   if r.returncode: print('SYNTAX FAIL',f.name,r.stderr,flush=True)
  print('node --check js/*.js sw.js completed',flush=True)
  for f in sorted((d/'tests').glob('*.mjs')):
   try:
    r=subprocess.run(['node',str(f)],cwd=d,capture_output=True,text=True,timeout=45)
    print(f.name,'PASS' if r.returncode==0 else 'FAIL', (r.stdout+r.stderr)[-1300:].strip(),flush=True)
   except subprocess.TimeoutExpired: print(f.name,'TIMEOUT',flush=True)
