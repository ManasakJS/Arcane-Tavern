"""Build file-level patches for the existing Arcane Tavern v0.08 clients."""
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile

REPO = 'ManasakJS/Arcane-Tavern'
ROOT = 'https://github.com/' + REPO + '/releases/'
DATA = 'ArcaneTavern3D_Data'
LAUNCHER = 'ArcaneTavernLauncher.exe'
GAME = 'ArcaneTavern3D.exe'
HOT = {'data': 'Data', 'art': 'CardArt', 'audio': 'Audio'}
PC = {'engine':'', 'managed':'', 'data-assets':'', 'server':'Server',
      'node-runtime':'Server', 'launcher':''}
EXCLUDE = {'patch-config.json', 'launcher-state.json', LAUNCHER+'.new',
           'Uninstall-ArcaneTavern3D.cmd'}
UNITY_BACKUP = 'ArcaneTavern3D_BackUpThisFolder_ButDontShipItWithYourGame'
WIN64_RUNTIME = {'concrt140.dll','DirectML.dll','dstorage.dll','dstoragecore.dll',
                 'msvcp140.dll','msvcp140_1.dll','msvcp140_2.dll','msvcp140_atomic_wait.dll',
                 'msvcp140_codecvt_ids.dll','vcruntime140.dll','vcruntime140_1.dll',
                 'vcruntime140_threads.dll'}

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def sha(stream):
    with stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()

def checked(name):
    require(name and not re.search(r'[\\<>:"|?*\x00-\x1f]', name) and
            all(part and not part.endswith((' ','.')) for part in name.split('/')),
            'Invalid path '+name)
    return name

def tag(version):
    require(re.fullmatch(r'v?[0-9][A-Za-z0-9._-]*',version),'Invalid version')
    return 'v'+version.removeprefix('v')

def pin(b, version):
    name = checked(b['assetName'])
    require('/' not in name and name.endswith('.zip'),name)
    url = b.get('downloadUrl') or ROOT+'download/'+tag(version)+'/'+name
    require(re.fullmatch(re.escape(ROOT)+r'download/v[0-9][\w.-]*/'+re.escape(name),url),
            'Expected pinned release URL '+url)
    return dict(b, downloadUrl=url)

def fetch(url, dest):
    with urllib.request.urlopen(url,timeout=120) as src, dest.open('wb') as out:
        shutil.copyfileobj(src,out)

def index_zip(b, fetcher):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)/'previous.zip'
        fetcher(b['downloadUrl'],path)
        require(sha(path.open('rb')) == b['sha256'],'Previous ZIP failed SHA-256')
        result = {}
        with zipfile.ZipFile(path) as z:
            for info in z.infolist():
                if not info.is_dir():
                    name = checked(info.filename)
                    require(name not in result,'Duplicate ZIP member')
                    result[name] = sha(z.open(info))
        return result

def scan(root, hot):
    groups = {k:{} for k in (HOT if hot else PC)}
    for path in root.rglob('*'):
        require(not path.is_symlink() and not path.is_junction(), 'Link in build '+str(path))
        if not path.is_file():
            continue
        name = checked(path.relative_to(root).as_posix())
        top, _, rest = name.partition('/')
        if hot:
            if top not in HOT.values() or not rest:
                continue
            group, name = next(k for k,v in HOT.items() if v == top), rest
        elif top == DATA:
            if rest.startswith('StreamingAssets/'):
                continue
            group = 'managed' if rest.startswith('Managed/') else 'data-assets'
        elif top == 'Server':
            group, name = ('node-runtime' if rest=='node.exe' else 'server'), rest
        elif top == LAUNCHER:
            group = 'launcher'
        elif name in EXCLUDE or top == UNITY_BACKUP:
            continue
        else:
            require(name in WIN64_RUNTIME or top in (GAME,'UnityPlayer.dll','UnityCrashHandler64.exe','GameAssembly.dll',
                            'MonoBleedingEdge','D3D12','UnityCrashHandler32.exe','baselib.dll',
                            'WinPixEventRuntime.dll','UnityPlayer.pdb','dbghelp.dll'),
                    'Review unexpected file in clean Windows build: '+name)
            group = 'engine'
        require(not name.lower().endswith(('.pem','.pfx','.key')) and
                not any(p.lower().startswith('.env') for p in name.split('/')),name)
        groups[group][name] = (path,sha(path.open('rb')),path.stat().st_size)
    return groups

def bundle(out, version, ident, base, hot, name=None, source=None, asset=None):
    asset = asset or ident+'.zip'
    dest = out/asset
    with zipfile.ZipFile(dest,'x',compression=zipfile.ZIP_DEFLATED) as z:
        z.comment = tag(version).encode()
        if source:
            z.write(source[0], name)
    if source:
        with zipfile.ZipFile(dest) as z:
            require(sha(z.open(name)) == source[1],'Build changed during packing')
    result = dict(id=ident,assetName=asset,sizeBytes=dest.stat().st_size,
                  sha256=sha(dest.open('rb')))
    if hot:
        result['targetSubdir'] = base
    else:
        result['extractSubdir'] = base
        result['probeFile'] = '/'.join(filter(None,[base,name]))
    return pin(result,version)

def plan(old, version, groups, out, hot=False, fetcher=None):
    fetcher = fetcher or fetch
    require(tag(old['version']) != tag(version),'Choose a new release tag')
    roots = HOT if hot else PC
    prev = {b['id']:pin(b,old['version']) for b in old['bundles']}
    deleted = set(old.get('deletedPaths') or [])
    require(old.get('schemaVersion') == 1 and len(prev)==len(old['bundles']),'Bad manifest')
    indices = {}
    entries = []
    for group,base in roots.items():
        data = groups[group]
        require(data and group in prev,'Missing build or previous bundle '+group)
        baseline = prev[group]
        require(baseline.get('targetSubdir' if hot else 'extractSubdir','')==base,
                'Bundle layout changed '+group)
        lines = [f'{n}|{f[2]}|{f[1]}' for n,f in data.items()]
        content = digest('\n'.join(sorted(lines,key=lambda x:x.encode('utf-16-be'))))
        if group == 'launcher':
            if content != baseline.get('contentHash'):
                baseline = bundle(out,version,group,'',False,LAUNCHER,data[LAUNCHER],
                                  'patch-launcher.zip')
                baseline['contentHash'] = content
            entries.append(baseline)
            continue
        entries.append(baseline)
        prior = old.get('fileIndex',{}).get(group)
        if prior is None:
            if content == baseline.get('contentHash'):
                continue
            prior = index_zip(baseline,fetcher)
        indices[group] = {}
        def target(name):
            return '/'.join(filter(None,[base,checked(name)]))
        for name in prior.keys()-data.keys():
            if group == 'engine' and name.startswith(UNITY_BACKUP+'/'):
                continue  # Never install or delete Unity's diagnostic backup files.
            deleted.add(target(name))
        for name,source in sorted(data.items()):
            key = target(name)
            deleted.discard(key)
            ident = 'file-'+digest(group+'/'+name)[:32]
            indices[group][name] = source[1]
            if prior.get(name) == source[1]:
                if ident in prev:
                    entries.append(prev[ident])
                continue
            # A new tag in the ZIP comment also handles deletion followed by identical resurrection.
            item = bundle(out,version,ident,base,hot,name,source,
                          ident+'-'+tag(version)+'.zip')
            entries.append(item)
    # v0.08 runs deletion only when at least one ZIP was downloaded.
    if deleted:
        require(not any(any(k.startswith(d+'/') or d.startswith(k+'/') or
                            k.casefold()==d.casefold() for d in deleted)
                        for g,files in groups.items() for n in files
                        for k in ['/'.join(filter(None,[roots[g],n]))]),
                'File/directory collision or case-only rename')
        if deleted == set(old.get('deletedPaths') or []) and 'cleanup' in prev:
            entries.append(prev['cleanup'])
        else:
            entries.append(bundle(out,version,'cleanup','',hot,asset='cleanup-'+
                                  ('hot-' if hot else 'pc-')+tag(version)+'.zip'))
    return dict(schemaVersion=1, version=version, bundles=entries, fileIndex=indices,
                buildTimeUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                deletedPaths=sorted(deleted))

def generate(build,out,version):
    require(not out.exists() and not out.is_relative_to(build),'Use a fresh output outside the build')
    stream = build/DATA/'StreamingAssets'
    for name in (GAME,LAUNCHER,'UnityPlayer.dll','Server/node.exe','Server/index.mjs',
                 DATA+'/globalgamemanagers',DATA+'/Managed/Assembly-CSharp.dll'):
        require((build/name).is_file(),'Incomplete build: '+name)
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        stage = Path(tmp)/'release'
        stage.mkdir()
        previous = None
        for hot in (False,True):
            name = ('hotpatch' if hot else 'launcher')+'-manifest.json'
            src = Path(tmp)/name
            fetch(ROOT+'latest/download/'+name,src)
            old = json.loads(src.read_text('utf-8-sig'))
            require(not previous or previous == old['version'],'Mixed versions, stop')
            previous = old['version']
            manifest = plan(old,version,scan(stream if hot else build,hot),stage,hot)
            raw = json.dumps(manifest,ensure_ascii=False,separators=(',',':')).encode()
            require(len(raw)<15000000,'Manifest too large')
            (stage/name).write_bytes(raw)
        require(len(list(stage.iterdir()))<=1000,'Too many GitHub assets, split the release')
        stage.rename(out)

def main():
    cli = argparse.ArgumentParser()
    cli.add_argument('version')
    cli.add_argument('--build',type=Path,default=Path('builds/ArcaneTavern3D-Win64'))
    cli.add_argument('--output',type=Path)
    cli.add_argument('--publish',action='store_true')
    args = cli.parse_args()
    version = args.version.removeprefix('v')
    label = tag(version)
    out = (args.output or Path('builds','delta-'+label)).resolve()
    generate(args.build.resolve(),out,version)
    files = sorted(out.iterdir())
    print(out,len(files)-2,'ZIPs',sum(f.stat().st_size for f in files),'bytes')
    if args.publish:
        def gh(*cmd):
            subprocess.run(['gh','release',*cmd,'--repo',REPO],check=True)
        head = subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
        gh('create',label,'--target',head,'--draft','--title','Arcane Tavern '+version,
           '--notes','File-level patch for Arcane Tavern '+version)
        for i in range(0,len(files),25):
            gh('upload',label,*map(str,files[i:i+25]))
        gh('edit',label,'--draft=false','--latest')

if __name__=='__main__':
    main()

