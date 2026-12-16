import tempfile, unittest, zipfile, shutil, json
from pathlib import Path
from unittest.mock import patch
import file_release as d

class ReleaseTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.game=self.root/'win'
        self.stream=self.game/d.DATA/'StreamingAssets'
        self.files={'engine':[d.GAME,'UnityPlayer.dll'],'launcher':[d.LAUNCHER],
            'managed':[d.DATA+'/Managed/Assembly-CSharp.dll',d.DATA+'/Managed/other.dll'],
            'data-assets':[d.DATA+'/globalgamemanagers'],'node-runtime':['node.exe'],
            'server':['index.mjs'],'art':['new.png','old.png'],'data':['a.json'],'audio':['a.wav']}
        self.urls={}
        self.cache={}
        self.installed={}
        self.host=self.root/'host'
        self.host.mkdir()
        for hot in (False,True):
            bundles=[]
            for group,base in (d.HOT if hot else d.PC).items():
                z=self.host/(group+'.zip')
                with zipfile.ZipFile(z,'w') as archive:
                    for n in self.files[group]:
                        p=(self.stream if hot else self.game)/base/n
                        p.parent.mkdir(exist_ok=True,parents=True)
                        p.write_text(n)
                        archive.write(p,n)
                b=dict(assetName=z.name,id=group,sha256=d.sha(z.open('rb')),sizeBytes=z.stat().st_size)
                b['targetSubdir' if hot else 'extractSubdir']=base
                groups=d.scan(self.stream if hot else self.game,hot)
                b['contentHash']=d.digest('\n'.join(sorted(f'{n}|{f[2]}|{f[1]}' for n,f in groups[group].items())))
                self.urls[d.pin(b,'0.08')['downloadUrl']]=z
                self.installed[group]=b['sha256']
                bundles.append(b)
            self.cache[('hotpatch' if hot else 'launcher')+'-manifest.json']=dict(
                version='0.08',schemaVersion=1,bundles=bundles,deletedPaths=[])

    def release(self,v):
        def get(url,dst):
            if '/latest/' in url:
                dst.write_text(json.dumps(self.cache[url.split('/')[-1]]))
            else:
                shutil.copyfile(self.urls[url],dst)
        out=self.root/v
        with patch.object(d,'fetch',get):
            d.generate(self.game,out,v)
        for p in out.glob('*.zip'):
            self.urls[d.ROOT+'download/v'+v+'/'+p.name]=p
        for p in out.glob('*.json'):
            self.cache[p.name]=json.loads(p.read_text())
            for b in self.cache[p.name]['bundles']:
                self.assertEqual(d.sha(self.urls[b['downloadUrl']].open('rb')),b['sha256'])
        return sorted(n for p in out.glob('*.zip') for n in zipfile.ZipFile(p).namelist())

    def test_change_skip_revert_remove_restore(self):
        self.assertEqual(self.release('0.09'),[])
        dll=self.game/d.DATA/'Managed/Assembly-CSharp.dll'
        art=self.stream/'CardArt/new.png'
        dll.write_bytes(b'v10')
        self.assertEqual(self.release('0.10'),[self.files['managed'][0]])
        dll.write_bytes(b'v11')
        art.write_bytes(b'art')
        self.assertEqual(self.release('0.11'),[self.files['managed'][0],art.name])
        todo=[b for m in self.cache.values() for b in m['bundles'] if self.installed.get(b['id'])!=b['sha256']]
        self.assertEqual(len(todo),2)
        self.assertTrue(all('/v0.11/' in b['downloadUrl'] for b in todo))
        art.unlink()
        self.assertEqual(self.release('0.12'),[])
        self.assertEqual(self.cache['hotpatch-manifest.json']['deletedPaths'],['CardArt/new.png'])
        self.assertTrue(list((self.root/'0.12').glob('cleanup*.zip')))
        art.write_bytes(b'art')
        dll.write_text(self.files['managed'][0])
        self.release('0.13')
        self.assertFalse(self.cache['hotpatch-manifest.json']['deletedPaths'])
        self.assertNotEqual(todo[1]['sha256'],self.cache['hotpatch-manifest.json']['bundles'][-2]['sha256'])
        self.assertEqual(self.release('0.14'),[])
        self.assertFalse(list((self.root/'0.14').glob('*.zip')))

    def test_bad_previous_asset(self):
        (self.game/'Server/index.mjs').write_text('updated')
        (self.host/'server.zip').write_text('corrupt')
        with self.assertRaisesRegex(ValueError,'SHA-256'):
            self.release('0.09')
        self.assertFalse((self.root/'0.09').exists())

    def test_added_file(self):
        (self.stream/'Data/fresh.json').write_text('new')
        self.assertEqual(self.release('0.09'),['fresh.json'])

    def test_windows_runtime_only(self):
        backup = self.game/d.UNITY_BACKUP
        backup.mkdir()
        (backup/'lib_burst_generated.txt').write_text('diagnostics')
        (self.game/'DirectML.dll').write_bytes(b'new')
        self.assertEqual(self.release('0.09'),['DirectML.dll'])
        (self.game/'unexpected.dll').write_bytes(b'unknown')
        with self.assertRaisesRegex(ValueError,'unexpected file'):
            d.scan(self.game,False)

if __name__=='__main__':
    unittest.main()

